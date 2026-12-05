/** Small hand-drawn line icons for the Go to panel (24 × 24, stroke = currentColor). */
const P: Record<string, string> = {
  gate: 'M4 21V9l8-5 8 5v12 M8 21v-7a4 4 0 0 1 8 0v7 M2 21h20',
  fir: 'M12 2l4 6h-2.5l4 5H15l4.5 6h-15L9 13H6.5l4-5H8z M12 19v3',
  blossom: 'M12 21v-6 M12 15c-3 0-6-2-6-5a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 3-3 5-6 5z M9 4.5l1 2 M15 4.5l-1 2 M12 3v2',
  stage: 'M3 20h18 M4 20v-6h16v6 M5 14l2-8h10l2 8 M9 10h6',
  shop: 'M4 10l1.5-5h13L20 10 M4 10c0 1.5 1.3 2.5 2.7 2.5S9.3 11.5 9.3 10c0 1.5 1.2 2.5 2.7 2.5s2.7-1 2.7-2.5c0 1.5 1.3 2.5 2.6 2.5S20 11.5 20 10 M5 12.5V20h14v-7.5 M10 20v-4h4v4',
  card: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M12 8l1.5 3L12 14l-1.5-3z M9 17h6',
  letter: 'M3 6h18v12H3z M3 6l9 7 9-7 M3 18l7-6 M21 18l-7-6',
  dice: 'M5 5h14v14H5z M9 9h.01 M15 9h.01 M12 12h.01 M9 15h.01 M15 15h.01',
  cup: 'M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z M16 10h2a2 2 0 0 1 0 4h-2 M8 3c0 1.5 1 1.5 1 3 M12 3c0 1.5 1 1.5 1 3',
  hall: 'M3 10l9-6 9 6 M5 10v10h14V10 M3 20h18 M9 20v-5h6v5 M8 12.5h.01 M16 12.5h.01',
  book: 'M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z M4 20a2 2 0 0 0 2 1h13v-3 M9 7h6',
  leaf: 'M5 19c0-8 5-14 14-14 0 9-6 14-14 14z M5 19l8-8',
  fire: 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z M5 21l14-3 M5 18l14 3',
  temple: 'M12 2l3 3H9z M6 9l6-4 6 4z M4 13l8-4 8 4z M6 13v8h12v-8 M10 21v-4h4v4',
  spring: 'M3 16c2 0 2 1.5 4.5 1.5S10 16 12 16s2.5 1.5 4.5 1.5S19 16 21 16 M5 20c2 0 2 1 4 1s2-1 3-1 1.5 1 3.5 1 2-1 3.5-1 M12 3c2 3 3 5 3 7a3 3 0 0 1-6 0c0-2 1-4 3-7z',
  bridge: 'M2 17c4-6 16-6 20 0 M2 17h20 M6 13.5V17 M10 12.2V17 M14 12.2V17 M18 13.5V17 M2 20h20',
  star: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M15.5 8.5l-2 5-5 2 2-5z',
  ribbon: 'M12 4c-2 0-3 2-3 3s1 2 3 2 3-1 3-2-1-3-3-3z M10 9l-3 11 3-2 2 2 M14 9l1 4',
};

export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] ?? P.compass} />
    </svg>
  );
}
