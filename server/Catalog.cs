using System.Text.Encodings.Web;
using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace BookHub;

/// <summary>
/// Katalog dosyası (database/katalog.json): kitaplar ve kategoriler proje dosyası olarak saklanır.
/// - Her kitap / kategori / stok değişikliğinde sunucu dosyayı otomatik günceller (ExportCatalog).
/// - Dosya GitHub'a girer; ekipten biri çekince yönetim panelinden "Dosyadan yükle" ile veritabanına alır (ImportCatalog).
/// - Kullanıcılar, şifreler, telefonlar ve siparişler bu dosyaya YAZILMAZ; onlar yalnızca yerel veritabanında kalır.
/// </summary>
public sealed partial class Database
{
    public record CatalogCategory(long Id, string Name, string GroupName);
    public record CatalogFile(int Version, string ExportedAt, List<CatalogCategory> Categories, List<Book> Books);
    public record CatalogStatus(bool Exists, string? ExportedAt, int FileBooks, int FileCategories, int DbBooks, int DbCategories);
    public record ImportResult(int Categories, int Books, int RemovedBooks, int RemovedCategories);

    static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, // Türkçe karakterler dosyada okunur kalsın
    };

    static readonly Lock CatalogLock = new();

    public void ExportCatalog(string path)
    {
        var data = new CatalogFile(
            Version: 1,
            ExportedAt: Now(),
            Categories: Query("SELECT Id, Name, GroupName FROM Categories ORDER BY Id",
                r => new CatalogCategory((long)r["Id"], (string)r["Name"], (string)r["GroupName"])),
            Books: Query(BookSelect + " ORDER BY b.Id", MapBook));

        lock (CatalogLock)
        {
            // Önce geçici dosyaya yaz, sonra yer değiştir: yazım yarıda kalırsa eski dosya bozulmaz
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(data, JsonOptions), new System.Text.UTF8Encoding(false));
            File.Move(tmp, path, overwrite: true);
        }
    }

    public CatalogFile? ReadCatalog(string path)
    {
        if (!File.Exists(path)) return null;
        lock (CatalogLock)
            return JsonSerializer.Deserialize<CatalogFile>(File.ReadAllText(path), JsonOptions);
    }

    public CatalogStatus GetCatalogStatus(string path)
    {
        var file = ReadCatalog(path);
        return new CatalogStatus(file is not null, file?.ExportedAt, file?.Books.Count ?? 0, file?.Categories.Count ?? 0,
            Convert.ToInt32(Scalar("SELECT COUNT(*) FROM Books")), Convert.ToInt32(Scalar("SELECT COUNT(*) FROM Categories")));
    }

    /// <summary>Dosyadaki katalogu veritabanına uygular: aynı Id'li kayıtlar güncellenir, yeniler eklenir,
    /// dosyada olmayan kitap ve kategoriler silinir. Hepsi tek işlemde (transaction) yapılır; hata olursa hiçbir şey değişmez.</summary>
    public ImportResult ImportCatalog(string path)
    {
        var data = ReadCatalog(path) ?? throw new FileNotFoundException("Katalog dosyası bulunamadı.", path);

        using var conn = Open();
        using var tx = conn.BeginTransaction();
        int Run(string sql, params (string, object?)[] args)
        {
            using var cmd = Cmd(conn, sql, args);
            cmd.Transaction = tx;
            return cmd.ExecuteNonQuery();
        }

        // Ad çakışmasını önlemek için önce dosyada olmayan kategorileri kaldır (kitapların kategorisi boşalır)
        var catIds = data.Categories.Select(c => c.Id).ToHashSet();
        var removedCats = 0;
        foreach (var id in Query("SELECT Id FROM Categories", r => (long)r["Id"]).Where(id => !catIds.Contains(id)))
            removedCats += Run("DELETE FROM Categories WHERE Id = $id", ("$id", id));

        foreach (var c in data.Categories)
            Run("""
                INSERT INTO Categories (Id, Name, GroupName) VALUES ($id, $n, $g)
                ON CONFLICT(Id) DO UPDATE SET Name = excluded.Name, GroupName = excluded.GroupName
                """, ("$id", c.Id), ("$n", c.Name), ("$g", c.GroupName));

        var bookIds = data.Books.Select(b => b.Id).ToHashSet();
        var removedBooks = 0;
        foreach (var id in Query("SELECT Id FROM Books", r => (long)r["Id"]).Where(id => !bookIds.Contains(id)))
            removedBooks += Run("DELETE FROM Books WHERE Id = $id", ("$id", id));

        foreach (var b in data.Books)
            Run("""
                INSERT INTO Books (Id, Title, Author, Publisher, Isbn, CategoryId, Condition, ConditionNote, Price, Stock, Pages, Year,
                                   Description, CoverColor, TextColor, CoverImage, BackCoverImage, Has3D, Featured, CreatedAt)
                VALUES ($id,$t,$a,$pub,$isbn,$cat,$cond,$note,$p,$s,$pg,$y,$d,$cc,$tc,$img,$bimg,$3d,$f,$c)
                ON CONFLICT(Id) DO UPDATE SET Title=excluded.Title, Author=excluded.Author, Publisher=excluded.Publisher,
                    Isbn=excluded.Isbn, CategoryId=excluded.CategoryId, Condition=excluded.Condition,
                    ConditionNote=excluded.ConditionNote, Price=excluded.Price, Stock=excluded.Stock, Pages=excluded.Pages,
                    Year=excluded.Year, Description=excluded.Description, CoverColor=excluded.CoverColor,
                    TextColor=excluded.TextColor, CoverImage=excluded.CoverImage, BackCoverImage=excluded.BackCoverImage,
                    Has3D=excluded.Has3D, Featured=excluded.Featured
                """,
                ("$id", b.Id), ("$t", b.Title), ("$a", b.Author), ("$pub", b.Publisher), ("$isbn", b.Isbn),
                ("$cat", b.CategoryId is { } cid && catIds.Contains(cid) ? cid : null),
                ("$cond", b.Condition), ("$note", b.ConditionNote), ("$p", b.Price), ("$s", b.Stock), ("$pg", b.Pages),
                ("$y", b.Year), ("$d", b.Description), ("$cc", b.CoverColor), ("$tc", b.TextColor), ("$img", b.CoverImage),
                ("$bimg", b.BackCoverImage), ("$3d", b.Has3D ? 1 : 0), ("$f", b.Featured ? 1 : 0), ("$c", b.CreatedAt));

        using (var meta = Cmd(conn, "INSERT OR REPLACE INTO Meta (Key, Value) VALUES ('seed_version', '2')"))
        {
            meta.Transaction = tx;
            meta.ExecuteNonQuery();
        }
        tx.Commit();
        return new ImportResult(data.Categories.Count, data.Books.Count, removedBooks, removedCats);
    }

    /// <summary>Artık hiçbir kitabın kullanmadığı yüklenmiş görseli siler (yalnızca /uploads/ altındakiler).</summary>
    public void DeleteUploadIfUnused(string? url, string webRoot)
    {
        if (url is null || !url.StartsWith("/uploads/")) return;
        if (Scalar("SELECT 1 FROM Books WHERE CoverImage = $u OR BackCoverImage = $u", ("$u", url)) is not null) return;
        var file = Path.GetFullPath(Path.Combine(webRoot, url.TrimStart('/').Replace('/', Path.DirectorySeparatorChar)));
        var uploads = Path.GetFullPath(Path.Combine(webRoot, "uploads")) + Path.DirectorySeparatorChar;
        if (file.StartsWith(uploads, StringComparison.OrdinalIgnoreCase) && File.Exists(file)) File.Delete(file);
    }
}
