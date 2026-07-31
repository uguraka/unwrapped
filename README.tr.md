# unwrapped

Spotify dinleme geçmişinin tam dökümü — Wrapped'in göstermedikleri dâhil, kendi
tarayıcınızda.

[English](README.md) · **Türkçe**

[**Canlı demoyu aç →**](https://example.github.io/unwrapped/#demo) *(örnek veri,
kayıt gerekmez, indirilecek bir şey yok)*

![Örnek arşivle açılmış rapor](docs/report.png)

Spotify Wrapped tek bir yıla bakar ve yalnızca gurur duyulacak kısmı gösterir.
Oysa aynı arşiv, hangi parçayı ilk sekiz saniyede atladığınızı, dinleme
saatlerinizin on yılda nasıl kaydığını, hangi sanatçının ilk ondan düştüğünü ve
uygulamayı hiç açmadığınız günleri de biliyor. unwrapped bunların hepsini
gösterir.

## Hiçbir şey yüklenmiyor

Sunucu yok, hesap yok, çerez yok, analitik yok. Arşiv tamamen sayfa içinde açılıp
işleniyor; her Spotify kaydında bulunan `ip_addr` alanı hiç okunmuyor. Ağ
sekmesini açıp doğrulayabilirsiniz: sayfa yüklendikten sonra tek bir istek
yapmıyor.

Projenin bir tutam statik dosyadan oluşmasının sebebi de bu. GitHub Pages'ten,
yerel bir klasörden ya da USB bellekten çalışır.

## Arşivi edinmek

Spotify'ın sizin için hazırlaması gerekiyor:

**Hesap → Gizlilik ayarları → Extended streaming history**

Genellikle birkaç hafta içinde e-postayla geliyor. Geldiğinde `my_spotify_data.zip`
dosyasını olduğu gibi sayfaya bırakın; açmanıza gerek yok. Tek tek
`Streaming_History_*.json` dosyaları da kabul ediliyor.

> Daha kısa bir yol yok. Spotify Web API'sinde dinleme geçmişi uç noktası
> bulunmuyor: `recently-played` son 50 parçayı döndürüyor ve daha geriye
> sayfalanamıyor. Kendi geçmişiniz için tek kaynak bu ihraç.

## İçinde neler var

On dört bölüm, 32 grafik ve her birinin altında bir tablo.

| Bölüm | Kapsamı |
|---|---|
| **Zirveler** | En çok dinlenen sanatçı, parça ve albümler; her albümün ne kadarını gerçekten dinlediğiniz; her yılın şampiyonu |
| **Türler** | Tür dağılımı ve türlerin yıllar içindeki payı *(opsiyonel — aşağıda)* |
| **Zaman** | Yıllara göre dinleme, ay ay seyir ve biriken toplam |
| **Ritim** | Gün × saat ısı haritası, programınızın yıllar içindeki kayması, hafta içi ile hafta sonu karşılaştırması, saat ve mevsim profilleri |
| **Takvim** | Her günün tek bir kare olarak hâli |
| **Yarıda bırakma** | Zamana ve saate göre atlama oranı, parçanın neresinde vazgeçtiğiniz, en çok terk ettiğiniz parçalar |
| **Keşif** | Yılda kaç yeni sanatçı, keşif payı, sıralama değişimi, geri dönenler |
| **Bağlılık** | Lorenz eğrisi ve Gini, ilk 10 ve ilk 50'deki yoğunlaşma, hiç bırakmadığınız sanatçılar |
| **Saplantı** | Bir gün ve bir hafta içinde en çok tekrarlanan parça |
| **Seanslar** | Uzunluk dağılımı ve en uzun on oturuşunuz |
| **Davranış** | Cihaz kırılımı, karıştır ve çevrimdışı oranları |
| **Gece** | Gece yarısı ile 05:00 arasında çalanlar, ayrıca her günün ilk ve son parçası |
| **Coğrafya** | Bağlantı ülkeleri ve hangi tarihlerde orada olduğunuz |
| **Rekorlar** | En yoğun gün ve hafta, en uzun seri, en uzun sessizlikler |

### Filtreler her şeye birlikte uygulanır

![Ritim bölümü](docs/rhythm.png)

Raporun üstündeki satır bütün bölümleri aynı anda daraltır: bir yıl seçin,
*Gece 00–05* veya *Yarıda bırakılanlar* kesitine geçin, ya da herhangi bir
sanatçı satırına tıklayıp bütün raporu yalnızca o sanatçı için yeniden
hesaplatın. On yıllık bir arşivde tam yeniden hesaplama yarım saniye sürüyor, bu
yüzden anında geliyormuş gibi hissediliyor.

### Yarıda bırakma, ayrıntılı

![Yarıda bırakma bölümü](docs/skipping.png)

### Paylaşılabilir kartlar

![Kart görüntüleyici](docs/cards.png)

Sekiz adet 1080×1350 kart; oklarla, ← → tuşlarıyla veya parmakla kaydırarak tek
tek geziliyor. Birini ya da hepsini indirebilirsiniz. PNG sayfanın içinde canvas
ile çiziliyor, yani siz paylaşmadıkça bunlar da cihazınızdan çıkmıyor.

### İki dil

Arayüz İngilizce ve Türkçe; sağ alttaki düğmeyle her an değiştirilebiliyor. Sayı,
tarih ve yüzde biçimleri seçilen dile uyuyor (`12.345,7` ile `12,345.7`) ve seçim
hatırlanıyor.

## Kendi kopyanızı çalıştırmak

Derleme adımı yok, dosyalar olduğu gibi servis ediliyor:

```bash
git clone https://github.com/<kullanıcı>/unwrapped.git
cd unwrapped
python3 -m http.server 8000     # ya da herhangi bir statik sunucu
```

Sonra <http://localhost:8000> adresini açın. Yayınlamak için GitHub Pages'i
deponun köküne yönlendirmek yeterli; başka ayar gerekmiyor.

> `index.html` dosyasını `file://` üzerinden açmak da çalışır, ama orada modül
> worker'ları engelli olduğu için işlem ana iş parçacığına düşer ve büyük bir
> arşivde sekme birkaç saniye donar. Statik sunucu daha iyi.

## Türler opsiyonel

Spotify'ın verdiği ihraçta **tür alanı hiç bulunmuyor.** Tür yalnızca Web API'nin
sanatçı uç noktasında var, bu yüzden bu bölüm isteğe bağlı: **Türleri getir**
düğmesine basıp kendi Spotify uygulamanızın Client ID'sini verin. İstekler
doğrudan tarayıcınızdan Spotify'a gider — arşivin kendisi hiçbir yere
gönderilmez — ve sonuç `localStorage`'a yazılır, ikinci açılışta tekrar
çekilmez.

Kurulumu iki dakika:
[Spotify geliştirici panelinde](https://developer.spotify.com/dashboard) ücretsiz
bir uygulama oluşturun ve yayınınızın `callback.html` adresini Redirect URI olarak
ekleyin. Pencere, yapıştırmanız gereken metni birebir gösteriyor.

Bu bölüm dışındaki her şey türler olmadan da çalışıyor.

## Verinin üç tuhaflığı

Sayıların nasıl okunması gerektiğini etkilediği için açıkça yazıyoruz:

1. **`skipped` alanı güvenilmez.** Gerçekten ileri tuşuyla biten çalmaların
   yalnızca küçük bir kısmında dolu. Buradaki bütün atlama sayıları bunun yerine
   dürüst sinyal olan `reason_end = "fwdbtn"` üzerinden hesaplanıyor.
2. **Parça süresi yok.** Bu yüzden bir parçanın süresi, o parça için kaydedilmiş
   en uzun çalma kabul ediliyor. En az bir kez sonuna kadar dinlenmiş her parça
   için doğru sonuç verir; ikiden fazla çalınmış hemen her şey buna giriyor.
3. **Satırlar yineleniyor.** Yıl bazlı dosyalar sınırlarda üst üste biniyor.
   Yinelenenler `(ts, uri, ms_played)` üçlüsüne göre ayıklanıyor ve sayısı
   raporun dibinde yazıyor.

`platform` alanı da onlarca varyantı olan serbest metin
(`Android OS 13 API 33 (…)` gibi); burada cihaz ailelerine indiriliyor.

## Nasıl çalışıyor

On yıllık bir dinleme geçmişi kabaca 130.000 çalma ve 104 MB JSON demek.
Ayrıştırılmış nesneleri bellekte tutmak birkaç yüz megabayta çıkıyor ve bir
telefon bunu kaldırmıyor; bu yüzden her dosya açılıyor, hemen typed-array
kolonlarına katlanıyor ve sıradakine geçmeden bırakılıyor.

```
zip → DecompressionStream('deflate-raw') → JSON.parse (dosya dosya)
    → typed-array kolonları + tekilleştirilmiş stringler
```

Gerçek bir on yıllık arşivde `node --expose-gc tools/bench.mjs` ile ölçülen:

| | |
|---|---|
| Çalma | 130.474 (887 yinelenen ayıklandı) |
| Yükleme, zip açma dâhil | 1,0 sn |
| Tam istatistik geçişi | 0,42 sn |
| Kolonlar | 4,36 MB typed array + 0,93 MB string |
| Ayrıştırma sırasında kullanılan heap | 170 MB (geçici JSON) |
| Sonrasında kalıcı | **9 MB** |

Bütün istatistikler bu kolonlar üzerinde düz döngüler; filtrelerin anında
dönmesinin sebebi de bu.

**Hiçbir bağımlılık yok.** Zip okuyucu, grafik motoru ve çeviriler deponun
içinde. Kurulacak bir şey yok, paketlenecek bir şey yok.

## Dosya düzeni

```
index.html          sayfa
app.css             tek stil dosyası, açık ve koyu tema
callback.html       yalnızca OAuth açılır penceresi için
src/
  i18n.js           İngilizce ve Türkçe metinler, dile duyarlı biçimlendirme
  unzip.js          ZIP merkezi dizini + platformun kendi inflate'i
  columns.js        kolon veri yapısı, string tekilleştirme, cihaz aileleri
  loader.js         dosya -> kolon (tarayıcıda ve Node'da aynı)
  worker.js         ayrıştırmayı ana iş parçacığından uzak tutar
  stats.js          yirmi analiz bölümü, hepsi tek bir görünüm üzerinden
  charts.js         satır içi SVG grafikler
  render.js         raporu kurar (saf: istatistik girer, HTML çıkar)
  main.js           sayfa bağlantıları, filtreler, dil, tema
  cards.js          paylaşılabilir kartlar ve PNG çıktısı
  enrich.js         opsiyonel Spotify API tür sorgusu
sample/             demo ve testlerin kullandığı sentetik arşiv
tools/              üreteç, testler, ölçüm, headless Chrome sürücüsü
reference/          çapraz kontrol için tutulan özgün Python prototipi
```

## Geliştirme

```bash
node tools/test.mjs                # 47 test, yalnızca sentetik veri
node tools/make-sample.mjs         # örnek arşivi yeniden üret
node tools/bench.mjs <arşiv>       # yükleme süresi ve bellek
node tools/drive.mjs <url> out.png --click='#demo' \
     --wait='document.querySelector("#report .filters")'
```

Test paketi yalnızca `sample/` içindeki sentetik arşivi okuyor. Bu bilinçli: kendi
dinleme geçmişiyle test eden bir depo yayınlanamaz, katkıda bulunan da onu
çalıştıramaz.

`reference/` klasöründe kodun taşındığı Python prototipi duruyor.
`tools/verify.mjs` gerçek bir arşiv üzerinde 36 hesaplanmış değeri ona karşı
sınıyor, böylece bir tanımı sessizce değiştiren bir düzenleme gürültülü şekilde
başarısız oluyor.

### Grafik eklemek

Üç kural, her biri ölçülebilir bir sebeple:

- **Bir seri, bir renk.** Sıralı bir listede bar uzunluğu değeri zaten kodluyor;
  üstüne renk rampası koymak aynı bilgiyi iki kez çizmek olur.
- **Her grafiğin tablo ikizi olur.** Hiçbir değer yalnızca renk ya da hover
  üzerinden erişilebilir kalmaz.
- **Eksen tavanı veri maksimumunu kapsamak zorunda,** yoksa işaretler çizim
  alanının dışına taşar.

Grafikler sabit bir birim uzayında çiziliyor, bu yüzden her çağrı kabının gerçek
genişliğini geçiyor (`W_FULL`, `W_HALF`, `W_NARROW`). Aksi hâlde 11 piksellik
yazı telefonda dört piksel olarak çiziliyor.

### Metin eklemek

Metinler `src/i18n.js` içinde yaşıyor ve iki dilde de bulunmak zorunda. Eksik bir
anahtarda veya doldurulmamış bir `{yer}` tutucusunda testler kırmızıya dönüyor.

## Lisans

MIT. `sample/` altındaki katalog tamamen kurgusal.
