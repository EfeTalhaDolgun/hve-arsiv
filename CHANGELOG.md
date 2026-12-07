# Değişiklikler

## 0.5.2

- Panel yenilendi (`panel.js`): lacivert kart, küçültülebilir başlık (durum kaydedilir), ilerleme çubuğu,
  anahtar (toggle) ayarlar, dikkat çekici ortam bekleme kutusu ve bitişte özet rozetleri.
  `prefers-reduced-motion` destekleniyor; `innerHTML` artık kullanılmıyor.
- Kod dışındaki `<platform>` gibi yer tutucular kaçışlanıyor; Obsidian ve benzeri görüntüleyiciler bunları
  HTML etiketi sanıp gizliyordu (Metasploit eğitimindeki payload biçimi).

## 0.5.1

- Eğitim sınavına bağlı dosyalar (ör. Ağ Trafiği Analizi'ndeki parolalı zip'ler) ve sınav notu artık `Sınav.md`'de.
- Başlığa kategori, zorluk, tahmini süre, hedef makine ve toplam puan eklendi.
- Bölüm notları (`info`) alıntı olarak ekleniyor.
- Başlık yapısı düzeltildi: bölüm metnindeki tekrar eden `# Başlık` atılıyor, alt başlıklar bölüm başlığının
  altına iniyor. Kod bloklarındaki `#` yorumlarına dokunulmuyor. Obsidian ana hattı ve yapay zekâ araçları için
  her bölüm artık tek ve doğru seviyede.

## 0.5.0

- Lab'ların analiz dosyaları (.pcap vb.) `dosyalar/` klasörüne iniyor; boyut, MD5 ve varsa parola `Sorular.md`'de listeleniyor.
- Başlıksız `:Image{...}` görselleri de çevriliyor (LLM Güvenliği'ndeki 2 görsel eksikti).
- `:sub[...]` dipnotları `<sub>` etiketine çevriliyor.
- Panelde "Lab dosyalarını da indir" seçeneği.

## 0.4.0

- Eğitimlerdeki görseller indiriliyor ve her içeriğin `görseller/` klasörüne konuyor.
- Sitenin `:Image[...]{src=...}` biçimi standart Markdown'a (`![](<görseller/x.webp>)`) çevriliyor;
  Obsidian ve benzeri araçlarda görseller görünüyor.
- Panelde "Görselleri de indir" seçeneği.

## 0.3.0

- Arşivleme haftaları sitenin sırasıyla geziyor. Sanal makineli alıştırmalarda durup
  "ortamı başlat" diye bekliyor; ortam açılınca rehber PDF'ini alıp devam ediyor.
- Bekleme sırasında **Alıştırmayı aç**, **Atla** ve **Durdur ve kaydet** butonları.
- Rehberler zip'e `Rehber.pdf` olarak giriyor; alınmayanlar `_İçindekiler.md`'de listeleniyor.
- Chrome'da büyük zip'ler sayfa tarafından indiriliyor (data: URL 2 MB sınırı).

## 0.2.3

- Content script'te `fetch` yerine `XMLHttpRequest` kullanılıyor. Firefox/Zen'de sayfaya ait Promise'leri await etmek "Permission denied to access property constructor" hatası veriyordu.
- Hata mesajları hangi adımda çıktığını gösteriyor (ör. `[anahtar isteği]`).

## 0.2.2

- Şifreleme arka plan betiğine taşındı. Firefox/Zen'de content script içindeki WebCrypto'nun verdiği "Permission denied to access property constructor" hatası çözüldü.
- Panelde sürüm numarası ve hatalarda hatanın çıktığı dosya/satır gösteriliyor.

## 0.2.1

- Firefox'ta "Permission denied to access property constructor" hatası düzeltildi.

## 0.2.0

- Arşiv tek `.zip` olarak iniyor, kaydetme konumu kullanıcıya soruluyor.
- `_İçindekiler.md` eklendi.
- Rehber PDF'leri için "konum sor" seçeneği.
- Sorular sitenin gerçek veri yapısından (`stepList`) okunuyor.

## 0.1.0

- İlk sürüm: haftalık klasörler, eğitim/sınav Markdown'ı, rehber PDF yakalama.
