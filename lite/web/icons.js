const icons = {
  list:'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  moon:'M21 14a9 9 0 0 1-11-11 9.2 9.2 0 1 0 11 11Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2M12 21v2M1 12h2M21 12h2M4 4l1.5 1.5M18.5 18.5L20 20M4 20l1.5-1.5M18.5 5.5L20 4',
  gear:'M10 2h4l.6 2.5 2.2 1.2 2.5-.6 2 3.5-1.8 1.9v3l1.8 1.9-2 3.5-2.5-.6-2.2 1.2L14 22h-4l-.6-2.5-2.2-1.2-2.5.6-2-3.5 1.8-1.9v-3L2.7 8.6l2-3.5 2.5.6 2.2-1.2ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  heart:'M12 21 3 12C-3 4 7 0 12 6 17 0 27 4 21 12Z',
  prev:'M4 4h2v16H4zM20 4 8 12l12 8Z',next:'M18 4h2v16h-2zM4 4l12 8L4 20Z',
  play:'M6 3v18l14-9Z',pause:'M6 4h4v16H6ZM14 4h4v16h-4Z',
  video:'M4 5h10q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM16 10l6-4v12l-6-4',
  headset:'M3 15v-3a9 9 0 1 1 18 0v3M3 14h4v7H5q-2 0-2-2ZM21 14h-4v7h2q2 0 2-2Z',
  close:'M5 5l14 14M19 5 5 19',shuffle:'M3 6h2c6 0 7 12 13 12h3M18 15l3 3-3 3M3 18h2q3 0 5-4M14 9q2-3 4-3h3M18 3l3 3-3 3',
  folder:'M2 6q0-2 2-2h6l2 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2ZM8 14h8M12 10v8',
  chevron:'M9 6l6 6-6 6'
};
function icon(name) {
  const fill=['prev','next','play','pause'].includes(name);
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(fill?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(fill?1:2)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>';
}
