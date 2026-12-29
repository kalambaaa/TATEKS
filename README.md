# TATEKS

QO‑100 dar bant için, eski ölçü aleti görünümlü bir şelale (waterfall) ressamı. Yazıyı, resmi ve fareyle çizdiğinizi SSB ses bandında bir sinyale çevirir; bu sinyal şelale ekranında yeniden resim olarak görünür.

https://github.com/user-attachments/assets/94e4c182-ba9c-4fe8-930a-34ca13e633ea

Videoyu indir: [TATEKS-tanitim.mp4](TATEKS-tanitim.mp4?raw=true)

## Özellikler

- **Çizim:** yazı, resim dosyası, kalem ve silgi. "Büyük tuvalde çiz" tüm pencereyi çizim alanına çevirir.
- **Türk bayrağı:** ay yıldızı kanundaki oranlarla tuvale yerleştirir ve ekranı kırmızı fosfora geçirir.
- **Canlı ekran:** spektrum ve şelale sürekli akar. "Dondur" görüntüyü durdurur.
- **Yazı okuma:** şelalede beliren yazıyı metne çevirir. Programın kendi yazı tipini harf harf tanır; başka yazılarda EXE, Windows'un yazı tanıma motorunu dener.
- **İbreli göstergeler:** seviye (dB), bant genişliği (kHz), süre (s).
- **QO‑100 skalası:** dar bant planı, iniş ve çıkış frekansları, uygunluk lambası.
- **Çıkış:** seçilen ses kartı ya da 48 kHz WAV dosyası. "Sessiz önizleme" hiç ses vermez.

## Çalıştırma

`TATEKS.exe` dosyasını çift tıklayın. Windows 10/11 ile Microsoft Edge veya Google Chrome gerekir. EXE dijital imzalı değildir; Windows ilk açılışta uyarı gösterebilir.

`TATEKS.html` aynı programdır ve doğrudan tarayıcıda da açılır.

## Yayına çıkmadan önce

- Program PTT'ye basmaz, vericiyi siz açıp kapatırsınız.
- Skala, AMSAT‑DL'nin yayımladığı plana dayanır. Güncel plana bakın: [P4‑A NB bandplan](https://amsat-dl.org/en/p4-a-nb-transponder-bandplan-and-operating-guidelines/).
- Dönüş sinyaliniz beacon'dan güçlü olmasın.
- Telsizle gerçek yayın henüz denenmedi.

## Derleme

Ek kurulum gerekmez; Windows ile gelen C# derleyicisi kullanılır.

```powershell
powershell -ExecutionPolicy Bypass -File kaynak\derle.ps1
```

Video `video\` klasöründeki `hazirla.ps1`, `cek.ps1` ve `birlestir.ps1` ile üretilir (ffmpeg gerekir). `video\ses\` klasörüne aynı adla başka WAV veya MP3 dosyaları koyarak seslendirmeyi değiştirebilirsiniz.
