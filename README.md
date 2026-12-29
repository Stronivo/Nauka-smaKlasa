# Centrum Nauki

Osobista aplikacja do nauki dla ósmej klasy. Działa w przeglądarce i offline (PWA). Wszystkie dane zostają na urządzeniu, w IndexedDB.

- Profile bez logowania, kilka niezależnych profili
- Przedmioty, działy i tematy
- Materiały: zdjęcia, PDF-y i notatki
- 7 typów pytań, tryby Nauka, Quiz, Test, Powtórka i Egzamin
- XP, poziomy, odznaki, serie i wykresy postępów
- Eksport i import kopii zapasowej (ZIP)
- Na start gotowe działy: Biologia · Genetyka (100 pytań), WOS · Człowiek i społeczeństwo (102) i Geografia · Afryka (214), dodawane do każdego profilu

## Uruchomienie

```bash
npm install
npm run dev      # tryb deweloperski
npm run build    # wersja produkcyjna (PWA)
npm run preview  # podgląd wersji produkcyjnej
```

Zbudowano w React, TypeScript, Tailwind CSS i Vite.
