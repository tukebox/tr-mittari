# TR-mittari – Toimitilojen puhtaanapidon laatu

Mobiilipuhelimelle tehty verkkolomake TR-mittarin täyttämiseen kierroksen aikana. Valmiin lomakkeen voi viedä Excel-tiedostoksi (samaan pohjaan kuin ennenkin) ja PDF-tiedostoksi.

## Käyttö

1. Täytä päivämäärä, rakennus/kohde ja osallistujat.
2. Kierroksella **napauta** vihreää (Kunnossa) tai punaista (Ei kunnossa) laskuria, niin havainto kirjautuu (+1).
   **Pidä laskuria pohjassa**, niin luku pienenee (−1).
3. 📝-painikkeella voit kirjoittaa kohtaan *Muut huomiot*.
4. Hakukentällä löydät tarkistettavan asian nopeasti (esim. "suihku", "wc" tai kohdan numero).
5. Yhteensä-luvut ja TR-indeksi (kunnossa ÷ kaikki havainnot) lasketaan automaattisesti.
6. Lopuksi paina **Vie Exceliin** ja/tai **Vie PDF:ksi**. Tiedostot latautuvat puhelimen Lataukset-kansioon.
7. **Uusi lomake** tyhjentää lomakkeen seuraavaa kierrosta varten. Osallistujat säilyvät.

Lomake tallentuu automaattisesti puhelimen selaimeen. Keskeneräinen kierros ei häviä, vaikka sivu suljettaisiin.
Tietoja ei lähetetä mihinkään palvelimelle.

## Tekninen toteutus

- Pelkät staattiset tiedostot (HTML, CSS, JavaScript) ilman käännösvaihetta. Toimii GitHub Pagesissa sellaisenaan.
- `template/tr-mittari-pohja.xlsx` on tyhjennetty Excel-pohja. Vienti kirjoittaa arvot suoraan pohjaan, joten muotoilut ja logo säilyvät.
- Kirjastot (`vendor/`): JSZip 3.10.1, jsPDF 3.0.4, jsPDF-AutoTable 5.0.9 (MIT-lisenssit).
- Tarkistettavat asiat ja niiden rivit Excel-pohjassa: `js/items.js`.

Paikallinen testaus:

```bash
python3 -m http.server 8765 --directory tr-mittari
```

Avaa sitten selaimessa http://localhost:8765.
