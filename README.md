# BookHub

Sıfır ve ikinci el kitapların satıldığı, kitapların 3 boyutlu incelenebildiği dijital kütüphane.

## Çalıştırma

`BookHub.bat` dosyasına çift tıklayın. Bat dosyası:

1. Sunucuyu derleyip başlatır (ilk açılış 20-30 sn sürebilir),
2. `database/bookhub.db` yoksa veritabanını oluşturup örnek verileri ekler,
3. Tarayıcıda **http://localhost:5080** adresini açar.

Kapatmak için siyah pencerede `Ctrl+C`'ye basın ya da pencereyi kapatın.
`VeritabaniniAc.bat` dosyası veritabanını *DB Browser for SQLite* ile açar.

Gereksinim: .NET 10 SDK (bu bilgisayarda kurulu).

## Hesaplar

| Kullanıcı | Şifre  | Rol      | Yetkiler                                        |
|-----------|--------|----------|-------------------------------------------------|
| admin     | 123456 | Yönetici | Kitap ekle/düzenle/sil, kapak yükle, siparişleri yönet, kategori ekle |
| misafir   | 123456 | Müşteri  | Kitapları gez, 3B incele, sepete ekle, satın al, favorilere ekle |

Giriş yapmadan da kitaplar gezilebilir; satın almak ve favorilere eklemek için giriş gerekir.

**Kayıt ol** (`kayit.html`): ad, soyad, telefon, kullanıcı adı ve şifre istenir; yeni hesaplar müşteri rolündedir.
- Kullanıcı adı 3-20 karakter; yalnızca İngilizce harf, rakam, nokta ve alt çizgi (Türkçe karakter yok), benzersiz.
- Telefon Türkiye cep numarası olmalı (05XX XXX XX XX), aynı numarayla ikinci hesap açılamaz.
- Şifre en az 8 karakter, en az bir harf ve bir rakam.
- Kurallar hem sayfada hem sunucuda kontrol edilir.

## Verilerin kaydedilmesi ve ekiple paylaşılması

| Ne | Nerede | GitHub'a gider mi |
|---|---|---|
| Kitaplar ve kategoriler | `database/bookhub.db` **ve** `database/katalog.json` | Evet (`katalog.json`) |
| Kapak görselleri | `wwwroot/uploads/` | Evet |
| Kullanıcılar, şifreler, telefonlar, siparişler | yalnızca `database/bookhub.db` | Hayır (kişisel veri) |

- Yönetim panelinde bir kitap eklenince, düzenlenince, silinince veya satış olunca `katalog.json` **otomatik** güncellenir.
- Var olan bir kitabı düzenlerken yüklenen kapak görseli **anında** kitaba kaydedilir; Kaydet'e basmak gerekmez.
  Değiştirilen eski görsel artık hiçbir kitapta kullanılmıyorsa diskten silinir.
- Formda kaydedilmemiş değişiklik varsa uyarı çıkar; kaydetmeden sekme değiştirirken veya sayfayı kapatırken sorulur.
- **Ekip arkadaşının değişikliklerini almak:** GitHub'dan çek (Pull) → Yönetim Paneli → Genel Bakış →
  **Dosyadan yükle**. Dosyadaki kitaplar eklenir/güncellenir, dosyada olmayanlar silinir; kullanıcılar ve siparişler etkilenmez.
  Dosya bozuksa hiçbir şey değişmez.
- Projeyi ilk kez kuran birinde veritabanı, örnek veriler yerine `katalog.json` dosyasından oluşturulur.

## Kategoriler

Kategoriler ana gruplar altında toplanır (Edebiyat, Düşünce & Bilim, Çocuk & Gençlik, Yaşam & Sanat).
Her sayfada üst menüdeki **Kategoriler** butonu soldan açılan bir çekmece açar; katalog sayfasında aynı menü
solda sabit durur. Gruplar tıklanınca açılıp kapanır. Yönetici yeni kategori eklerken ana grubunu da seçer.

Örnek veriler sürüm numarasıyla (`Meta` tablosu, `seed_version`) eklenir: her sürüm bir kez çalışır,
yöneticinin sildiği örnek kitaplar yeniden açılışta geri gelmez.

## Favoriler ve tema

- **Favoriler:** Kitap kapaklarındaki ve kitap sayfasındaki kalp butonuyla eklenir/çıkarılır.
  Her kullanıcının favorileri veritabanında (`Favorites` tablosu) tutulur, **Favorilerim** sayfasında listelenir.
- **Tema:** Üst menüdeki ay / güneş düğmesi açık ve koyu tema arasında geçiş yapar. Seçim tarayıcıda hatırlanır;
  hiç seçim yapılmadıysa bilgisayarın açık/koyu ayarı kullanılır (`js/theme.js`). Renkler `css/style.css`
  başındaki değişkenlerde tanımlıdır.

## Klasör yapısı

```
BookHub/
├─ BookHub.bat            Tek tıkla başlatma
├─ VeritabaniniAc.bat     Veritabanını DB Browser ile açar
├─ database/
│  ├─ schema.sql          Tablo tanımları (her açılışta "yoksa oluştur")
│  └─ bookhub.db          SQLite veritabanı (otomatik oluşur)
├─ server/                ASP.NET Core API (C#)
│  ├─ Program.cs          Uç noktalar (endpoint) ve yetki kontrolleri
│  └─ Database.cs         Tüm SQL, şifreleme, örnek veriler
└─ wwwroot/               Site (saf HTML + CSS + Vanilla JS)
   ├─ index.html          Anasayfa – 3B dönen kitap rafı
   ├─ kitaplar.html       Katalog (Sıfır / İkinci El / kategori / arama)
   ├─ kitap.html          Kitap detayı – 3B görüntüleyici
   ├─ sepet.html          Sepet ve satın alma
   ├─ siparislerim.html   Kullanıcının siparişleri
   ├─ favoriler.html      Kullanıcının favori kitapları
   ├─ giris.html          Giriş
   ├─ admin.html          Yönetim paneli (yalnızca admin)
   ├─ css/  js/           Stiller ve scriptler
   └─ uploads/            Yüklenen kapak görselleri
```

## 3B kitaplar

3B görüntü kütüphane kullanılmadan **CSS 3D transform** ile çizilir (`js/app.js → createBook3D`).
Her kitabın kalınlığı sayfa sayısına göre hesaplanır. Yönetici her kitap için:

- **3B görüntüleyici açık** → detay sayfasında sürüklenerek döndürülebilir 3B kitap, kapalıysa düz kapak,
- **Anasayfa 3B rafında göster** → anasayfadaki dönen halkada yer alır.

Kapak görseli yüklenmezse kitap, seçilen renklerle otomatik bir kapak olarak çizilir.
Yalnızca ön kapak görseli yüklenir; 3B kitabın arka yüzü kapak renginde çizilir (arka kapak görseli özelliği iptal edildi).

## API

| Metot | Adres                      | Yetki     |
|-------|----------------------------|-----------|
| POST  | /api/auth/login            | herkes    |
| POST  | /api/auth/register         | herkes    |
| POST  | /api/auth/logout           | herkes    |
| GET   | /api/auth/me               | herkes    |
| GET   | /api/books?condition=sifir\|ikinci_el&category=&q=&sort= | herkes |
| GET   | /api/books/{id}            | herkes    |
| POST / PUT / DELETE | /api/books[/{id}] | admin |
| POST  | /api/upload                | admin     |
| PUT   | /api/books/{id}/image      | admin (görseli anında kaydeder) |
| GET   | /api/admin/catalog         | admin (katalog dosyası durumu) |
| POST  | /api/admin/catalog/export \| import | admin |
| GET / POST | /api/categories       | herkes / admin |
| GET   | /api/favorites             | giriş yapmış |
| POST / DELETE | /api/favorites/{bookId} | giriş yapmış |
| POST  | /api/orders                | giriş yapmış |
| GET   | /api/orders                | kendi siparişleri (admin: hepsi) |
| PUT   | /api/orders/{id}/status    | admin     |
| GET   | /api/stats                 | admin     |
| GET   | /api/users                 | admin (şifre bilgisi döndürmez) |

## Render'da yayınlama (Docker)

Projenin kökündeki `Dockerfile` ile Render'da çalışır.

1. render.com → **New → Web Service** → GitHub deposunu (`BookHub`) bağla.
2. **Language / Runtime:** Docker · **Branch:** main · **Instance type:** Free.
3. **Environment Variables** kısmına ekle: `BOOKHUB_ADMIN_PASSWORD` = en az 8 karakterlik güçlü bir şifre.
   (Eklenmezse yönetici şifresi koddaki örnek şifre olur; yayındaki sitede herkes yönetici olarak girebilir.)
4. **Deploy Web Service** → birkaç dakika sonra `https://<ad>.onrender.com` adresinde açılır.

Ücretsiz plan notları:
- Site 15 dakika kullanılmazsa uyur; ilk girişte 30-60 saniyede uyanır.
- Disk kalıcı değildir: her yeniden başlatmada veritabanı `schema.sql` + `katalog.json` ile yeniden kurulur.
  Kitaplar, kategoriler ve kapaklar (GitHub'daki) geri gelir; canlı sitede açılan üyelikler, siparişler,
  favoriler ve panelden yapılan değişiklikler kaybolur. Kalıcı değişiklikleri bilgisayarda yapıp GitHub'a gönderin;
  Render her push'ta siteyi otomatik günceller.
- Giriş sayfasındaki "deneme hesapları" kutusu yalnızca localhost'ta görünür.

## İnternete taşırken

- Site ile API ayrı katmanlardır; `wwwroot` başka bir sunucuya taşınsa da aynı `/api` adreslerini kullanır.
- Veritabanı değişecekse (MySQL, PostgreSQL, SQL Server) yalnızca `server/Database.cs` ve `database/schema.sql`
  güncellenir. Şemadaki notlar tip karşılıklarını gösterir.
- Yayına almadan önce: `admin` / `misafir` şifrelerini değiştirin, HTTPS kullanın,
  giriş sayfasındaki "deneme hesapları" kutusunu kaldırın.
- Şifreler PBKDF2-SHA256 ile tuzlanarak saklanır; oturumlar `HttpOnly` çerez ile tutulur.
