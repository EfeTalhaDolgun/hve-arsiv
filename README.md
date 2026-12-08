<p align="center">
  <img src="docs/panel.svg" width="380" alt="HVE Arşiv paneli: ilerleme çubuğu, ayar anahtarları ve ortam bekleme uyarısı">
</p>

<p align="center">
  <img src="extension/icons/icon-128.png" width="96" alt="HVE Arşiv">
</p>

<h1 align="center">HVE Arşiv</h1>

<p align="center">
  Hackviser Enterprise (Siber Vatan Atölye) eğitimlerini, sınav sorularını ve rehber PDF'lerini<br>
  <b>haftalara göre klasörleyip</b> tek tıkla arşivleyen tarayıcı eklentisi.
</p>

<p align="center">
  <a href="https://github.com/EfeTalhaDolgun/hve-arsiv/releases/latest"><img alt="Sürüm" src="https://img.shields.io/github/v/release/EfeTalhaDolgun/hve-arsiv?label=s%C3%BCr%C3%BCm&color=0ea5e9"></a>
  <img alt="Firefox" src="https://img.shields.io/badge/Firefox%20%2F%20Zen-121%2B-FF7139?logo=firefoxbrowser&logoColor=white">
  <img alt="Chrome" src="https://img.shields.io/badge/Chrome%20%2F%20Edge%20%2F%20Brave-MV3-4285F4?logo=googlechrome&logoColor=white">
  <img alt="Lisans" src="https://img.shields.io/badge/lisans-MIT-green">
</p>

---

## Neden?

Eğitimleri sayfa sayfa okumak yerine düzenli bir Markdown arşivi olarak indirip
**NotebookLM, Obsidian, ChatGPT/Claude** gibi araçlara verebilmek için.
Arşivin başındaki `_İçindekiler.md` dosyası, yapay zekâ araçlarının yapıyı anlamasını kolaylaştırır.

## Özellikler

- 📚 **Sıralı arşiv:** Tüm haftalar tek `.zip` dosyasında. Nereye kaydedileceğini sen seçersin.
- 🗂️ **Haftalık klasörler:** Eğitimler ve sınavlar (lab/alıştırma) ayrı klasörlerde.
- 🖼️ **Görseller:** Dersteki görseller indirilip standart Markdown'a bağlanır (Obsidian'da görünür).
- 📦 **Lab dosyaları:** Laboratuvarların `.pcap` gibi analiz dosyaları MD5 bilgisiyle iner.
- 📝 **Sorular:** Eğitim sonu sınavları (şıklarıyla) ve lab/alıştırma görevleri (puan ve cevap biçimiyle).
- 📄 **Rehber PDF'leri:** Alıştırmalarda ortamı açmanı bekler, rehberi alıp zip'e ekler.
- 🔒 **Sadece okur:** Eklenti yalnızca GET isteği atar, hesabında hiçbir şeyi değiştirmez. Sadece hesabının zaten erişebildiği içerik alınır.

## Çıktı

```
Hackviser-Arsiv-2026-12-07.zip
└── Hackviser/
    ├── _İçindekiler.md
    └── 1. Hafta/
        ├── Eğitimler/
        │   └── Cyber Kill Chain/
        │       ├── Cyber Kill Chain.md     ← ders içeriği
        │       ├── Sınav.md                ← eğitim sonu sınavı
        │       └── görseller/              ← dersteki görseller
        └── Sınavlar/
            ├── Telnet Kimlik Doğrulama/
            │   ├── Sorular.md              ← soru + dosya listesi (MD5)
            │   └── dosyalar/               ← lab dosyası (.pcap)
            └── File Hunter/
                ├── Sorular.md              ← görevler
                └── Rehber.pdf              ← write-up (ortam açıkken)
```

### Obsidian'da nasıl görünür

Zip'i çıkarıp `Hackviser/` klasörünü Obsidian'da **Open folder as vault** ile aç; `_İçindekiler.md` giriş noktasıdır.
Dersler haftalık klasör ağacında gezilir, başlıklar Obsidian'ın Outline panelinde tek ve düzgün seviyede çıkar.
Görseller standart Markdown ile bağlı olduğundan yazının içinde görünür, `Rehber.pdf` dosyaları Obsidian'ın
kendi PDF görüntüleyicisinde açılır. Kod dışındaki `<platform>` gibi yer tutucular kaçışlandığı için kaybolmaz.

<p align="center"><img src="docs/screenshot.png" width="820" alt="Örnek görsel: haftalık klasör ağacı, ders içeriği ve başlıklar paneli"><br><sub>Örnek görsel</sub></p>

## Kurulum

[Releases](../../releases) sayfasından son `hve-arsiv-x.y.z.zip` dosyasını indirip bir klasöre çıkar.

<details>
<summary><b>Firefox / Zen</b></summary>

1. Adres çubuğuna `about:debugging#/runtime/this-firefox` yaz.
2. **Load Temporary Add-on…** → çıkardığın klasördeki `manifest.json` dosyasını seç.

> Geçici kurulum tarayıcı kapanınca silinir. Kalıcı kurulum için imzalı `.xpi` sürümü hazırlanıyor.

</details>

<details>
<summary><b>Chrome / Edge / Brave</b></summary>

1. `chrome://extensions` (Edge: `edge://extensions`) adresine git.
2. Sağ üstten **Geliştirici modu**nu aç.
3. **Paketlenmemiş öğe yükle** → çıkardığın klasörü seç.

</details>

## Kullanım

1. [atolye.sibervatan.org](https://atolye.sibervatan.org) adresinde giriş yap.
2. Sol alttaki panelden **📚 Arşivle (.zip)**'e bas.
3. Eklenti haftaları sırayla gezer. Eğitim ve laboratuvarları kendisi alır.
4. Sanal makineli bir alıştırmaya gelince durur ve hangisinde olduğunu yazar
   (ör. _3. Hafta → Arrow_). **↗ Alıştırmayı aç** ile yeni sekmede aç, **Ortamı başlat**'a bas.
   Ortam açılınca eklenti rehber PDF'ini alıp kendiliğinden devam eder.
   İstemediğin alıştırmayı **Atla**, yarıda bırakmak için **⏹ Durdur ve kaydet**.
5. Sonunda her şey tek zip olarak iner; kaydedeceğin yeri seçersin.

> Rehberi alınan her alıştırmadan sonra ortamı durdurmayı unutma.
> Rehber beklemek istemezsen "Alıştırmalarda ortamı bekle" kutusunu kapat.

## Nasıl çalışıyor?

Platform API trafiğini kendi şifreleme katmanıyla (`hve-envelope v1`) koruyor. Eklenti bu protokolü
tarayıcının **WebCrypto** API'si ile uyguluyor:

```
İstemci                                   Sunucu
  │  POST /api/transport/keys {publicKey}   │
  │ ──────────────────────────────────────► │   ECDH P-256 anahtar değişimi
  │ ◄────────────────────────────────────── │   {id, publicKey, salt, now}
  │                                          │
  │  ortak sır ──HKDF-SHA256──► AES-256-GCM anahtarı
  │                                          │
  │  GET /api/...                            │
  │  x-hve-key:  <id>                        │
  │  x-hve-seal: AES-GCM({m, u, t, n}, aad="seal")
  │ ──────────────────────────────────────► │
  │ ◄────────────────────────────────────── │   AES-GCM(JSON, aad="response:<n>")
```

| Dosya                                      | Görev                                                          |
| ------------------------------------------ | -------------------------------------------------------------- |
| [`hve-client.js`](extension/hve-client.js) | API istemcisi: istekleri sayfadan oturum çerezleriyle gönderir |
| [`crypto-bg.js`](extension/crypto-bg.js)   | Anahtar değişimi, mühürleme ve çözme (arka planda, WebCrypto)  |
| [`markdown.js`](extension/markdown.js)     | API verisini Markdown'a çevirme, dosya adı temizleme           |
| [`zip.js`](extension/zip.js)               | Bağımlılıksız ZIP oluşturucu (UTF-8 dosya adları)              |
| [`content.js`](extension/content.js)       | Panel, toplu arşivleme, "Rehberi aç" yakalama                  |
| [`background.js`](extension/background.js) | `downloads` API ile kaydetme                                   |

Kullanılan uç noktalar: `/api/me/assignments` (haftalar) ve `/api/contents/{id}` (içerik ve sorular).

## Geliştirme

```bash
npm install
npm test              # sahte sunucuya karşı protokol, Markdown ve zip testleri
npm run lint          # web-ext lint
npm run start:firefox # eklenti yüklü geçici bir Firefox açar
npm run build         # dist/hve-arsiv-x.y.z.zip
```

Yeni sürüm: `manifest.json` ve `package.json` içindeki sürümü artır, sonra
`git tag v0.3.0 && git push --tags`. GitHub Actions testleri çalıştırıp zip'i Releases'a ekler.

## Yasal not

Bu proje Hackviser veya Siber Vatan ile bağlantılı değildir. Yalnızca kendi hesabının erişebildiği
içerikleri kişisel çalışma amacıyla kaydetmek için tasarlanmıştır. İçeriklerin hakları sahiplerine aittir;
indirilen materyalleri paylaşmadan önce platformun kullanım şartlarını kontrol et.

Fikir ilhamı: [Canka76/hve-scraper](https://github.com/Canka76/hve-scraper).

## Lisans

[MIT](LICENSE)
