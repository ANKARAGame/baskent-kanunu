# Başkent Kanunu

Ankara’nın gerçek sokak haritasında geçen, tarayıcıda oynanan ücretsiz bir 3D açık dünya oyunu.

Ankara’ya döndün, borçların da seni bekliyor. Yürü, araba sür, taksi işi yap, polisten kaç ve altı hikâye görevini bitir.

**Oyna:** https://ankaragame.github.io/baskent-kanunu/

Kurulum gerekmez. Bilgisayarda klavye ve fareyle, telefonda dokunmatik düğmelerle oynanır. Oyun yavaş çalışırsa duraklatma ekranından grafik ayarını düşür.

## Tuşlar

| Tuş | İş |
| --- | --- |
| W A S D | Yürü, sür |
| Fare | Etrafa bak |
| F | Arabaya bin, in |
| E | Görev al, boyat |
| Boşluk | Zıpla, el freni |
| Shift | Koş |
| Sol tık, sağ tık | Yumruk ya da ateş, nişan al |
| Q ya da 1-5 | Silah seç |
| R | Mermi doldur, arabada radyo |
| H, C | Arabada korna, kamera |
| M | Harita, duraklat |

## Kendi bilgisayarında çalıştırma

Derleme adımı yok. Dosyalar bir web sunucusundan açılmalı, `index.html` çift tıklanınca çalışmaz:

```
python3 -m http.server 8000
```

Sonra tarayıcıda `http://localhost:8000` adresini aç.

## Kaynaklar ve lisanslar

Oyunda kullanılan açık kaynakların tam listesi ve şartları [LISANSLAR.txt](LISANSLAR.txt) dosyasında ve oyunun içindeki "Kaynaklar ve lisanslar" ekranında.

- Harita verisi © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright) ve [Overture Maps Foundation](https://overturemaps.org). `harita/` klasöründeki türetilmiş harita [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) ile paylaşılır.
- 3D motoru: [three.js](https://threejs.org), MIT lisansı.

Kişiler, olaylar, işletmeler ve markalar kurgudur. Gerçek sokak ve yapı adları yalnız yer göstermek için kullanıldı; bu yerlerin ve kurumların oyunla bir bağı yoktur.
