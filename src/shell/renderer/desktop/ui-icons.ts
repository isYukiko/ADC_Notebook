import {t} from './runtime.js';

export const circuitPaths:Record<string,string>={
  'Op Amp':'M2 8h4m-4 8h4M6 3v18l14-9zM20 12h2M8 9h3M8 15h3M9.5 13.5v3',
  Comparator:'M1 8h3M1 16h3M4 3v18l13-9zM7 9h3M7 15h3M8.5 13.5v3M17 12h2V7h4',
  ADC:'M2 5l10-3 10 3v14l-10 3-10-3zM4 12q2-7 4 0t4 0M14 15h2V9h2v6h2',
  DAC:'M2 5l10-3 10 3v14l-10 3-10-3zM4 15h2V9h2v6h2M12 12q2-7 4 0t4 0',
  Capacitor:'M2 12h7M9 4v16M15 4v16M15 12h7',
  Resistor:'M1 12h3l2-5 3 10 3-10 3 10 3-10 2 5h3',
  MOSFET:'M2 12h6M8 5v14M11 5v14M11 7h7V2M11 17h7v5M18 12h-7m3-3-3 3 3 3',
  Inductor:'M1 14h2c0-9 6-9 6 0 0-9 6-9 6 0 0-9 6-9 6 0h2',
  'Current Source':'M12 1v4M12 19v4M12 5a7 7 0 1 0 .01 0M12 16V8m-3 3 3-3 3 3',
  'Voltage Source':'M12 1v4M12 19v4M12 5a7 7 0 1 0 .01 0M10 10h4m-2-2v4M10 15h4',
  Clock:'M1 17h4V7h6v10h6V7h6',
  Sine:'M2 12c3-11 7-11 10 0s7 11 10 0',
  Spectrum:'M2 3v18h20M6 18v-5M10 18V4M14 18v-7M18 18v-3',
  'Bode Plot':'M3 3v18h18M6 7h6l9 10M12 12v1m0 3v1',
  Noise:'M1 12h3l2-6 3 13 2-10 3 6 3-12 2 14 2-5h2',
  Chip:'M5 5h14v14H5zM9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3M19 8h3m-3 4h3m-3 4h3',
  Layout:'M3 3h7v7H3zM14 14h7v7h-7zM14 4h6v6M4 14v6h6M10 10l4 4',
  Probe:'M2 22l5-5M5 15l4 4M7 14l9-9 3 3-9 9M17 6l4-4M14 18h2l2-5 2 5h2'
};

export const officePaths={
  Meeting:'M9 4a3 3 0 1 0 0 6 3 3 0 1 0 0-6M2 17v-1a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v1M16 4a3 3 0 0 1 0 6m2 2a4 4 0 0 1 4 4v1M2 20h20',
  Book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  'Wall Clock':'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M12 6v6l4 2',
  Calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M8 3v4m8-4v4M3 10h18M7 14h1m3 0h1m3 0h1M7 17h1m3 0h1',
  Presentation:'M2 4h20M4 4v12h16V4M12 16v3l-4 3m4-3 4 3M7 12l3-3 3 2 4-4',
  Briefcase:'M5 7h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V9q0-2 2-2M9 7V4h6v3M3 12q9 4 18 0M12 13v3',
  Mail:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M3 7l9 6 9-6',
  Bookmark:'M6 21V5q0-2 2-2h8q2 0 2 2v16l-6-4z'
};

const iconPaths:Record<string,string>={...circuitPaths,...officePaths};

export const icon = (name:string)=>Object.hasOwn(iconPaths,name)
  ?'<svg class="lucide" aria-hidden="true" viewBox="0 0 24 24"><path d="'+iconPaths[name]+'"/></svg>'
  :'<svg class="lucide" aria-hidden="true"><use href="#ic-'+esc(name)+'"/></svg>';

export const esc = (s: string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

export const tones = ['#2870df','#8250ce','#058876','#d15e30','#b04285','#26849d'];

export const category = (name:string) => t(({presim:'Pre-layout',postsim:'Post-layout',measurement:'Measurement',debug:'Debug'} as Record<string,string>)[name.toLowerCase()] ?? 'Design note');
