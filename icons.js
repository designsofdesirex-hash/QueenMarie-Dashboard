(() => {
  const paths = {
    spark:'<path fill="currentColor" stroke="none" d="M12 0C13.3 9 14.5 10.6 22 12 14.5 13.4 13.3 15 12 24 10.7 15 9.5 13.4 2 12 9.5 10.6 10.7 9 12 0Z"/>',
    monogram:'<g fill="currentColor" stroke="none"><path fill-rule="evenodd" d="M17 5C7 5 1 13 1 24S7 43 17 43 33 35 33 24 27 5 17 5ZM17 6.5C24 6.5 27 13 27 24S24 41.5 17 41.5 7 35 7 24 10 6.5 17 6.5Z"/><path d="M9 38C13 31 19 34 25 39S38 52 45 44C42 55 31 53 24 46S15 32 9 40ZM33 6H44L54 34 63 6H72V7.4H68V41H72V42.5H58V41H62V13L52 43H51L40 12V37Q40 41 45 41V42.5H33V41Q38 41 38 37V7.4H33Z"/></g>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18M8 14h.1M12 14h.1M16 14h.1M8 17.5h.1M12 17.5h.1"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
    down:'<path d="m6 9 6 6 6-6"/>',
    arrowUpRight:'<path d="M5 19 19 5M6 5h13v13"/>',
    up:'<path d="M12 20V4m-6 6 6-6 6 6"/>',
    right:'<path d="M3 12h17m-6-6 6 6-6 6"/>',
    chevronRight:'<path d="m9 5 7 7-7 7"/>',
    check:'<path d="m4 12 5 5L20 6"/>',
    visits:'<circle cx="9" cy="7.5" r="3.5"/><path d="M2 20v-1a7 5 0 0 1 14 0v1M16 4a3.5 3.5 0 0 1 0 7m2 3c3 1 4 2 4 6"/>',
    clicks:'<path d="m9 9 12 5-5 2-2 5-5-12ZM4 4l2 2M2 10h3m5-8v3m4 1 2-2M4 16l2-2"/>',
    rate:'<circle cx="12" cy="12" r="9.5"/><path d="m8.5 15.5 7-7"/><circle cx="8.7" cy="8.7" r="1"/><circle cx="15.3" cy="15.3" r="1"/>',
    gift:'<rect x="2" y="8" width="20" height="4" rx="1"/><path d="M4 12v9h16v-9M12 8v13M12 8C0 8 6-4 12 8c6-12 12 0 0 0Z"/>',
    globe:'<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M3 12h18"/>',
    desktop:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>',
    phone:'<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18.5h2"/>',
    tablet:'<rect x="4" y="2" width="16" height="20" rx="2.5"/><path d="M11 18.5h2"/>',
    LoyalFans:'<path d="M12 21C9 18 2 14 2 8a5.6 5.6 0 0 1 10-3 5.6 5.6 0 0 1 10 3c0 6-7 10-10 13Z"/><path d="m6 12 4-3 2 4 5-6"/>',
    Vinted:'<path d="M3 3h5l4 14 5-14h4l-7 18H9Z"/>',
    Revolut:'<path d="M5 21V3h9a5 5 0 0 1 0 10H5m8 0 6 8"/>',
    TipFunder:'<circle cx="12" cy="12" r="9"/><path d="M8 9h8m-4 0v8"/>',
    Telegram:'<path d="M2 11 22 3l-4 18-7-5 6-8-9 6Z"/>',
    X:'<path d="M3 3h5.7L21 21h-5.7zM20.4 3 13 11.4M3 21l7.9-9"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>'
  };
  paths['Amazon Wishlist'] = paths.gift;
  paths['X Main'] = paths['X Backup'] = paths.X;
  paths['Marie’s Slave Prison'] = paths['Telegram DM'] = paths.Telegram;
  window.QueenMarieIcon = (name,size=18) => '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 '+(name==='monogram'?'73 54':'24 24')+'" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||paths.globe)+'</svg>';
})();
