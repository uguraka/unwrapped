# unwrapped

Spotify dinleme geçmişinin tam dökümü — Wrapped'in göstermedikleri dâhil.

Arşivini tarayıcıya bırakırsın, on yıllık dinleme geçmişin 14 bölümlük bir rapora
dönüşür. **Hiçbir şey yüklenmez.** Sunucu yok, hesap yok, çerez yok, analitik yok:
zip senin diskinde açılır, hesaplama senin cihazında yapılır. Kayıtlardaki
`ip_addr` alanı hiç okunmaz.

Arayüz **Türkçe ve İngilizce**; sağ alttaki düğmeyle anında geçilir, seçim
tarayıcıda hatırlanır. Sayı, tarih ve yüzde biçimleri de dile göre değişir.

**[Canlı demo →](#)** · örnek arşivle gezmek için "Örnek veriyle gez"e bas,
kendi verini beklemene gerek yok.

---

## Neden

Wrapped yılda bir kez, sadece o yıla bakar ve yalnızca gurur duyulacak
istatistikleri gösterir. Oysa aynı arşivde şunlar da var:

- **Yarıda bıraktıkların.** Hangi parçaya kaçıncı saniyede ileri tuşuna bastığın.
- **Keşif oranın.** Yeni müziğe ayırdığın payın yıllar içinde nasıl kapandığı.
- **Sıralamanın el değiştirmesi.** Bir sanatçının ilk 10'dan 71. sıraya düşüşü.
- **Ritmin.** Gün × saat ısı haritası, aktif olmadığın günler, sessiz dönemler.
- **Nerede olduğun.** Her kaydın bağlantı ülkesi — arşivin en beklenmedik alanı.
- **Saplantıların.** Bir günde 40 kez çaldığın parça.

## Kullanımı

Arşivi Spotify'dan istemen gerekiyor: **Hesap → Gizlilik ayarları → Extended
streaming history**. Hazırlanması birkaç hafta sürebiliyor. (Bunun kısa yolu yok:
Web API'de dinleme geçmişi uç noktası bulunmuyor, `recently-played` yalnızca son
50 parçayı verir. Geçmişe dönük tek kaynak bu ihraç.)

Gelen `my_spotify_data.zip`'i sayfaya sürükle. Zip'i açmana bile gerek yok.
Tek tek `Streaming_History_*.json` dosyaları da kabul edilir.

### Kendi kopyanı çalıştırmak

Derleme adımı yok — dosyalar olduğu gibi servis edilir:

```bash
git clone https://github.com/<kullanıcı>/unwrapped.git
cd unwrapped
python3 -m http.server 8000     # ya da herhangi bir statik sunucu
```

Sonra `http://localhost:8000` adresini aç. GitHub Pages'e koymak için deponun
kökünü yayınlamak yeterli.

> `file://` üzerinden de çalışır ama modül worker'ları engellendiği için analiz
> ana iş parçacığına düşer; büyük arşivlerde sekme birkaç saniye donar.

## Neler var

| Bölüm | İçerik |
|---|---|
| Zirveler | En çok dinlenen sanatçı, parça, albüm; albümlerin ne kadarını dinlediğin; yılın şampiyonları |
| Türler | Tür dağılımı ve türlerin yıllara göre seyri *(opsiyonel, aşağıya bak)* |
| Zaman | Yıllık ve aylık dinleme eğrisi, biriken toplam |
| Ritim | Gün × saat ısı haritası, programın yıllar içindeki kayması, hafta içi/hafta sonu karşılaştırması, saat/gün/mevsim profilleri |
| Takvim | Her günün ayrı karesi, GitHub tarzı |
| Yarıda bırakma | Atlama oranı, saate göre atlama, parçanın neresinde bıraktığın, en çok atlananlar |
| Keşif | Yeni sanatçılar, keşif payı, sıralama değişimi, geri dönenler |
| Bağlılık | Lorenz eğrisi, Gini, yoğunlaşma, hiç bırakmadıkların |
| Saplantı | Bir gün ve bir haftada en çok tekrarlananlar |
| Seanslar | Uzunluk dağılımı, en uzun 10 seans |
| Davranış | Cihaz kırılımı, karıştır ve çevrimdışı oranları |
| Gece | 00–05 arası dinleme, günün ilk ve son parçası |
| Coğrafya | Bağlantı ülkeleri ve tarihleri |
| Rekorlar | En yoğun gün ve hafta, en uzun seri, en uzun sessizlikler |

Üstteki filtre satırı her şeyi birlikte daraltır: yıl seç, "Gece 00–05" ya da
"Yarıda bırakılanlar" kesitine geç, ya da bir sanatçı satırına tıklayıp bütün
raporu ona göre yeniden hesapla. Onbinlerce kayıtta bile anında döner.

**Kartlar** düğmesi paylaşılabilir 1080×1350 PNG'ler üretir. Sekiz kart tek tek
gezilir (oklar, ← → tuşları, mobilde kaydırma), teker teker ya da topluca
indirilir. Görsel de tarayıcıda oluşur, hiçbir yere gönderilmez.

## Türler hakkında

Spotify'ın verdiği dosyalarda **tür alanı yok.** Tür yalnızca Web API'nin
sanatçı ucundan geliyor. O yüzden bu bölüm opsiyonel: "Türleri getir" düğmesiyle
kendi Spotify uygulama kimliğini girip türleri çekebilirsin. İstekler doğrudan
tarayıcından Spotify'a gider, arada sunucu yoktur, arşivin gönderilmez. Sonuç
`localStorage`'a yazılır, ikinci açılışta tekrar çekilmez.

Bunu istemiyorsan rapor türler dışında eksiksiz çalışır.

## Verinin bilmen gereken üç tuhaflığı

Bunlar rapordaki hesapları doğrudan etkiliyor, o yüzden açıkça yazıyorum:

1. **`skipped` alanı güvenilmez.** Ham veride kayıtların yalnızca küçük bir
   kısmında `true` görünürken `reason_end = "fwdbtn"` (ileri tuşu) dörtte birinde
   çıkıyor. Buradaki bütün atlama hesapları ileri tuşu sinyaline dayanır.
2. **Parça süresi yok.** Bu yüzden bir parçanın süresi, o parçanın *gördüğümüz en
   uzun çalınma değeri* kabul edilir. En az bir kez sonuna kadar dinlenmiş her
   parça için bu doğru sonucu verir.
3. **Yinelenen satırlar var.** Yıllık dosyalar sınırlarda üst üste biniyor;
   `(ts, uri, ms_played)` üçlüsüne göre ayıklanır ve kaç satır atıldığı raporun
   dibinde yazar.

Bir de: `platform` alanı `Android OS 8.1.0 API 27 (HUAWEI, SNE-LX1)` gibi onlarca
serbest metin içeriyor, cihaz ailesine indirilir.

## Nasıl çalışıyor

Bir on yıllık arşiv ~130.000 kayıt ve ~104 MB JSON demek. Ham nesneleri
tutmak birkaç yüz MB'a çıkar ve telefonu öldürür. Onun yerine her dosya tek tek
açılır, hemen kolonlara katlanır ve bırakılır:

```
zip  →  DecompressionStream('deflate-raw')  →  JSON.parse (dosya dosya)
     →  typed array kolonları + string tablosu
```

On yıllık gerçek bir arşivde ölçülen (`node --expose-gc tools/bench.mjs`):

| | |
|---|---|
| Kayıt | 130.474 (887 yinelenen ayıklandı) |
| Yükleme | 1,6 sn — zip'i açmak dâhil |
| Tam istatistik geçişi | 0,57 sn |
| Kolonlar | 4,36 MB typed array + 0,93 MB string |
| Yükleme anında kullanılan heap | 93 MB (JSON geçici nesneleri) |
| Toplama sonrası kalıcı | **9 MB** |

Ham nesneleri tutan naif bir yaklaşımın 200 MB'ın üstünde kalıcı ayak izi olurdu.
Bütün istatistikler bu kolonlar üzerinde düz döngüler olduğu için tam yeniden
hesaplama yarım saniye sürer — filtrelerin anında dönmesinin sebebi bu.

Zip okuyucu ve grafik motoru elle yazıldı; **hiçbir bağımlılık yok** — ne çalışma
zamanında ne de derlemede.

```
index.html          sayfa
app.css             tek stil dosyası, açık/koyu tema
callback.html       yalnızca OAuth açılır penceresi için
src/
  i18n.js           Türkçe/İngilizce metinler, dile duyarlı sayı biçimi
  unzip.js          ZIP merkezi dizini + platformun kendi inflate'i
  columns.js        kolonlar, string tablosu, cihaz normalizasyonu
  loader.js         dosyaları kolonlara çevirir (tarayıcı ve Node'da aynı)
  worker.js         analizi ana iş parçacığından çıkarır
  stats.js          20 analiz bölümü, hepsi bir "görünüm" üzerinde
  charts.js         inline SVG grafikler
  render.js         raporu kurar (saf: istatistik girer, HTML çıkar)
  main.js           sayfa bağlantıları, filtreler, tema
  cards.js          paylaşılabilir kartlar ve PNG
  enrich.js         opsiyonel Spotify API tür zenginleştirmesi
tools/
  make-sample.mjs   sentetik örnek arşiv üretir
  test.mjs          test paketi
  bench.mjs         yükleme ölçümü
  verify.mjs        Python prototipine karşı doğrulama
  drive.mjs         headless Chrome sürücüsü (ekran görüntüsü, konsol)
reference/          ilk Python prototipi — ürün değil, referans
```

## Geliştirme

```bash
node tools/test.mjs                          # 47 test, yalnızca sentetik veri
node tools/make-sample.mjs                   # örnek arşivi yeniden üret
node tools/bench.mjs <arşiv>                 # yükleme süresi ve bellek
node tools/drive.mjs http://localhost:8000 out.png --click='#demo' \
     --wait='document.querySelector("#report .filters")'
```

Testler yalnızca `sample/` içindeki sentetik arşivi okur. Bu bilinçli: kendi
dinleme geçmişiyle test eden bir depo yayınlanamaz ve katkıda bulunan onu
çalıştıramaz.

`reference/python-prototype/` ilk keşif aracıdır. `tools/verify.mjs` JS portunu
onun sayılarına karşı sınar; port yazarken üç gerçek hata orada yakalandı
(güvenilmez `skipped` alanı, veri maksimumunun altında kalan eksen tavanı,
takvim ısı haritasının lineer ölçekte tek renge düşmesi).

### Katkı

Grafik eklerken üç kural var, hepsi ölçülebilir sebeplerle:

- **Bir seri, bir renk.** Sıralı listelerde bar uzunluğu değeri zaten kodluyor;
  üstüne renk rampası koymak aynı bilgiyi iki kez çizmektir.
- **Her grafiğin tablo ikizi olur.** Hiçbir değer yalnızca renge veya hover'a
  bağlı kalmaz.
- **Eksen tavanı veri maksimumunu kapsar.** Aksi halde çubuklar çizim alanının
  dışına taşar.

Grafikler sabit bir birim uzayında çizildiği için her çağrı kabının gerçek
genişliğini geçmek zorundadır (`W_FULL`, `W_HALF`, `W_NARROW`); yoksa 11 piksellik
yazı telefonda 4 piksele iner.

Metin eklerken sabit dizi yazma: her şey `src/i18n.js` içindeki sözlükten gelir ve
iki dilde de bulunmak zorundadır — testler eksik anahtarı ve doldurulmamış
`{yer}` tutucusunu yakalar.

## Lisans

MIT. `sample/` altındaki katalog tamamen kurgusaldır.
