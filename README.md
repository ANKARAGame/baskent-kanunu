# Başkent Kanunu

Ankara’nın gerçek sokak haritasında geçen, tarayıcıda oynanan ücretsiz bir 3D açık dünya oyunu.

Ankara’ya döndün, borçların da seni bekliyor. Yürü, araba ve motosiklet sür, polisten kaç ve iki hikâyedeki on üç görevi bitir. Kazandığın parayla araba, ev ve kıyafet al, arabanı güçlendir. Arada yarış, dolmuş hattı, paket ve taksi işi yap, şehre saklanmış 30 güneş kursunu bul, rekorlarını skor kartıyla paylaş.

**Oyna:** https://angaracity.com/

Kurulum gerekmez. Bilgisayarda klavye ve fareyle, telefonda dokunmatik düğmelerle oynanır: yayayken ve araçtayken yalnız o an gereken düğmeler görünür, çubuğu sonuna kadar itince koşarsın. Oyun yavaş çalışırsa duraklatma ekranından grafik ayarını düşür. Aynı ekrandaki Mevsim ayarı kışı açar: kar yağar, yollar kayganlaşır, fren mesafesi uzar, insanlar mont ve bere giyer.

## Tuşlar

| Tuş | İş |
| --- | --- |
| W A S D | Yürü, sür |
| Fare | Etrafa bak |
| F | Arabaya ya da motosiklete bin, in |
| E | Görev ya da iş al, garaja, eve, mağazaya gir, sıradaki göreve taksiyle git, boyat |
| Boşluk | Zıpla, el freni |
| Shift | Koş |
| Sol tık, sağ tık | Yumruk ya da ateş, nişan al |
| Q ya da 1-6 | Silah çemberi (basılı tut, fareyle seç, bırak), silah seç |
| R | Mermi doldur, arabada radyo |
| H, C | Arabada korna, kamera |
| M | Harita, duraklat |
| Haritada tekerlek, + ve −, sürükleme | Yaklaş, uzaklaş, gez (telefonda iki parmak) |
| Haritada tıklama | İşaret koy ya da kaldır; mor çizgi işarete götürür |

## Kendi bilgisayarında çalıştırma

Derleme adımı yok. Dosyalar bir web sunucusundan açılmalı, `index.html` çift tıklanınca çalışmaz:

```
python3 -m http.server 8000
```

Sonra tarayıcıda `http://localhost:8000` adresini aç.

## Kodun lisansı

Oyunun kendi kodu (`js/`, `index.html`, `style.css`) [PolyForm Noncommercial License 1.0.0](LICENSE.md) ile paylaşılır. Ticari olmayan amaçlarla kullanabilir, değiştirebilir ve paylaşabilirsin; satamazsın.

Required Notice: Copyright 2026 ANKARAGame (https://github.com/ANKARAGame/baskent-kanunu)

Bu lisans harita verisini, insan modellerini, dokuları, yazı tipini ve three.js’i kapsamaz. Onlar aşağıdaki kendi lisanslarında kalır.

## Kaynaklar ve lisanslar

Oyunda kullanılan açık kaynakların tam listesi ve şartları [LISANSLAR.txt](LISANSLAR.txt) dosyasında ve oyunun içindeki "Kaynaklar ve lisanslar" ekranında.

- Harita verisi © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright) ve [Overture Maps Foundation](https://overturemaps.org). `harita/` klasöründeki türetilmiş harita [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) ile paylaşılır.
- 3D motoru: [three.js](https://threejs.org), MIT lisansı ([metni](vendor/LICENSE-three.txt)).
- İnsan modelleri ([MakeHuman](http://www.makehumancommunity.org) ve topluluğu) ile [Poly Haven](https://polyhaven.com/license) dokuları: CC0 1.0.

Kişiler, olaylar, işletmeler ve markalar kurgudur. Gerçek sokak ve yapı adları yalnız yer göstermek için kullanıldı; bu yerlerin ve kurumların oyunla bir bağı yoktur.
