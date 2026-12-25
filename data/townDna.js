/**
 * LI-16 "Town DNA" Historical & Cultural Composer Matrix
 *
 * Maps Long Island's real founding eras, cultural identities, and local sonic landmarks
 * directly into the 6-channel GBA orchestral engine.
 *
 * Schema attached to every station in data/atlas.js:
 *   foundedYear:  number (e.g. 1640, 1653, 1870, 1947)
 *   era:          "colonial_1600s" | "maritime_1800s" | "gilded_age" | "midcentury_boom" | "modern_hub"
 *   trait:        "folklore_eerie" | "nightlife_arts" | "harbor_village" | "aviation_rail" |
 *                 "vineyard_farm" | "surf_boardwalk" | "academic_historic" | "suburban_cozy"
 *   signatureSfx: "none" | "foghorn" | "lirr_chime" | "carousel_organ" | "church_bell" |
 *                 "duck_pond" | "harbor_bell" | "vintage_propeller" | "lighthouse_wind"
 */

export const TOWN_DNA_OVERRIDES = {
  // ===== 1600s COLONIAL FOUNDATIONS =====
  southampton: { foundedYear: 1640, era: 'colonial_1600s', trait: 'academic_historic', signatureSfx: 'church_bell' },
  southold: { foundedYear: 1640, era: 'colonial_1600s', trait: 'harbor_village', signatureSfx: 'church_bell' },
  cutchogue: { foundedYear: 1640, era: 'colonial_1600s', trait: 'vineyard_farm', signatureSfx: 'church_bell' },
  mattituck: { foundedYear: 1640, era: 'colonial_1600s', trait: 'vineyard_farm', signatureSfx: 'church_bell' },
  orient: { foundedYear: 1640, era: 'colonial_1600s', trait: 'harbor_village', signatureSfx: 'foghorn' },
  jamesport: { foundedYear: 1640, era: 'colonial_1600s', trait: 'vineyard_farm', signatureSfx: 'harbor_bell' },
  hempstead: { foundedYear: 1643, era: 'colonial_1600s', trait: 'academic_historic', signatureSfx: 'church_bell' },
  roslyn: { foundedYear: 1643, era: 'colonial_1600s', trait: 'academic_historic', signatureSfx: 'duck_pond' },
  'east-hampton': { foundedYear: 1648, era: 'colonial_1600s', trait: 'harbor_village', signatureSfx: 'church_bell' },
  'shelter-island': { foundedYear: 1652, era: 'colonial_1600s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  huntington: { foundedYear: 1653, era: 'colonial_1600s', trait: 'nightlife_arts', signatureSfx: 'church_bell' },
  'oyster-bay': { foundedYear: 1653, era: 'colonial_1600s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  setauket: { foundedYear: 1655, era: 'colonial_1600s', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'east-setauket': { foundedYear: 1655, era: 'colonial_1600s', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'stony-brook': { foundedYear: 1655, era: 'colonial_1600s', trait: 'academic_historic', signatureSfx: 'church_bell' },
  brookhaven: { foundedYear: 1655, era: 'colonial_1600s', trait: 'harbor_village', signatureSfx: 'church_bell' },
  bridgehampton: { foundedYear: 1656, era: 'colonial_1600s', trait: 'vineyard_farm', signatureSfx: 'church_bell' },
  sagaponack: { foundedYear: 1656, era: 'colonial_1600s', trait: 'vineyard_farm', signatureSfx: 'church_bell' },
  westbury: { foundedYear: 1658, era: 'colonial_1600s', trait: 'suburban_cozy', signatureSfx: 'church_bell' },
  smithtown: { foundedYear: 1665, era: 'colonial_1600s', trait: 'folklore_eerie', signatureSfx: 'church_bell' },
  'glen-cove': { foundedYear: 1668, era: 'colonial_1600s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  amagansett: { foundedYear: 1680, era: 'colonial_1600s', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  islip: { foundedYear: 1683, era: 'colonial_1600s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'miller-place': { foundedYear: 1679, era: 'colonial_1600s', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'wading-river': { foundedYear: 1671, era: 'colonial_1600s', trait: 'harbor_village', signatureSfx: 'duck_pond' },
  'water-mill': { foundedYear: 1644, era: 'colonial_1600s', trait: 'vineyard_farm', signatureSfx: 'church_bell' },
  'north-sea': { foundedYear: 1640, era: 'colonial_1600s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  quogue: { foundedYear: 1659, era: 'colonial_1600s', trait: 'harbor_village', signatureSfx: 'foghorn' },
  westhampton: { foundedYear: 1666, era: 'colonial_1600s', trait: 'harbor_village', signatureSfx: 'church_bell' },
  yaphank: { foundedYear: 1739, era: 'colonial_1600s', trait: 'folklore_eerie', signatureSfx: 'church_bell' },
  jericho: { foundedYear: 1650, era: 'colonial_1600s', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'east-norwich': { foundedYear: 1660, era: 'colonial_1600s', trait: 'suburban_cozy', signatureSfx: 'church_bell' },
  'st-james': { foundedYear: 1685, era: 'colonial_1600s', trait: 'academic_historic', signatureSfx: 'church_bell' },

  // ===== 1800s MARITIME, WHALING & VILLAGE ERA =====
  'babylon-village': { foundedYear: 1689, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'duck_pond' },
  'cold-spring-harbor': { foundedYear: 1653, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'sag-harbor': { foundedYear: 1707, era: 'maritime_1800s', trait: 'nightlife_arts', signatureSfx: 'harbor_bell' },
  'bay-shore': { foundedYear: 1708, era: 'maritime_1800s', trait: 'nightlife_arts', signatureSfx: 'foghorn' },
  patchogue: { foundedYear: 1750, era: 'maritime_1800s', trait: 'nightlife_arts', signatureSfx: 'harbor_bell' },
  sayville: { foundedYear: 1761, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'west-sayville': { foundedYear: 1765, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  riverhead: { foundedYear: 1792, era: 'maritime_1800s', trait: 'vineyard_farm', signatureSfx: 'duck_pond' },
  montauk: { foundedYear: 1796, era: 'maritime_1800s', trait: 'surf_boardwalk', signatureSfx: 'lighthouse_wind' },
  'port-washington': { foundedYear: 1644, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'port-jefferson': { foundedYear: 1836, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'foghorn' },
  northport: { foundedYear: 1837, era: 'maritime_1800s', trait: 'nightlife_arts', signatureSfx: 'harbor_bell' },
  greenport: { foundedYear: 1838, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'carousel_organ' },
  bellport: { foundedYear: 1829, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'blue-point': { foundedYear: 1815, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  bayport: { foundedYear: 1850, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  bayville: { foundedYear: 1858, era: 'maritime_1800s', trait: 'surf_boardwalk', signatureSfx: 'carousel_organ' },
  'sea-cliff': { foundedYear: 1883, era: 'maritime_1800s', trait: 'nightlife_arts', signatureSfx: 'harbor_bell' },
  freeport: { foundedYear: 1892, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'rockville-centre': { foundedYear: 1893, era: 'maritime_1800s', trait: 'nightlife_arts', signatureSfx: 'lirr_chime' },
  amityville: { foundedYear: 1894, era: 'maritime_1800s', trait: 'folklore_eerie', signatureSfx: 'church_bell' },
  'kings-park': { foundedYear: 1885, era: 'maritime_1800s', trait: 'folklore_eerie', signatureSfx: 'church_bell' },
  'lake-ronkonkoma': { foundedYear: 1843, era: 'maritime_1800s', trait: 'folklore_eerie', signatureSfx: 'duck_pond' },
  'shelter-island-heights': { foundedYear: 1872, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'dering-harbor': { foundedYear: 1870, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'new-suffolk': { foundedYear: 1840, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'fishers-island': { foundedYear: 1640, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'foghorn' },
  'hampton-bays': { foundedYear: 1860, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'foghorn' },
  'westhampton-beach': { foundedYear: 1866, era: 'maritime_1800s', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'ocean-beach': { foundedYear: 1921, era: 'maritime_1800s', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  saltaire: { foundedYear: 1917, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'foghorn' },
  'fair-harbor': { foundedYear: 1923, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  kismet: { foundedYear: 1925, era: 'maritime_1800s', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  mineola: { foundedYear: 1858, era: 'maritime_1800s', trait: 'aviation_rail', signatureSfx: 'lirr_chime' },
  'east-rockaway': { foundedYear: 1869, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'point-lookout': { foundedYear: 1880, era: 'maritime_1800s', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'center-moriches': { foundedYear: 1820, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  eastport: { foundedYear: 1845, era: 'maritime_1800s', trait: 'vineyard_farm', signatureSfx: 'duck_pond' },
  flanders: { foundedYear: 1785, era: 'maritime_1800s', trait: 'vineyard_farm', signatureSfx: 'duck_pond' },
  springs: { foundedYear: 1845, era: 'maritime_1800s', trait: 'nightlife_arts', signatureSfx: 'harbor_bell' },

  // ===== GILDED AGE GOLD COAST ESTATES =====
  'great-neck': { foundedYear: 1644, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'harbor_bell' },
  'great-neck-estates': { foundedYear: 1911, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'kings-point': { foundedYear: 1924, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'harbor_bell' },
  'sands-point': { foundedYear: 1910, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'foghorn' },
  'garden-city': { foundedYear: 1869, era: 'gilded_age', trait: 'aviation_rail', signatureSfx: 'church_bell' },
  'old-westbury': { foundedYear: 1924, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'locust-valley': { foundedYear: 1667, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'church_bell' },
  manhasset: { foundedYear: 1680, era: 'gilded_age', trait: 'suburban_cozy', signatureSfx: 'church_bell' },
  'munsey-park': { foundedYear: 1929, era: 'gilded_age', trait: 'suburban_cozy', signatureSfx: 'church_bell' },
  plandome: { foundedYear: 1911, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  brookville: { foundedYear: 1931, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'old-brookville': { foundedYear: 1929, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'upper-brookville': { foundedYear: 1932, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'church_bell' },
  muttontown: { foundedYear: 1931, era: 'gilded_age', trait: 'suburban_cozy', signatureSfx: 'church_bell' },
  lattingtown: { foundedYear: 1931, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'mill-neck': { foundedYear: 1925, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'duck_pond' },
  matinecock: { foundedYear: 1928, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'centre-island': { foundedYear: 1926, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'cove-neck': { foundedYear: 1927, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'harbor_bell' },
  'laurel-hollow': { foundedYear: 1926, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'lloyd-harbor': { foundedYear: 1926, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'lighthouse_wind' },
  'huntington-bay': { foundedYear: 1924, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  asharoken: { foundedYear: 1925, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'foghorn' },
  'eatons-neck': { foundedYear: 1798, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'lighthouse_wind' },
  nissequogue: { foundedYear: 1926, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'duck_pond' },
  'head-of-the-harbor': { foundedYear: 1928, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  'old-field': { foundedYear: 1927, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'lighthouse_wind' },
  'belle-terre': { foundedYear: 1931, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'foghorn' },
  brightwaters: { foundedYear: 1916, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'duck_pond' },
  oakdale: { foundedYear: 1878, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'duck_pond' },
  'great-river': { foundedYear: 1887, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'duck_pond' },
  'shinnecock-hills': { foundedYear: 1891, era: 'gilded_age', trait: 'surf_boardwalk', signatureSfx: 'lighthouse_wind' },

  // ===== MID-CENTURY SUBURBAN & AVIATION BOOM =====
  levittown: { foundedYear: 1947, era: 'midcentury_boom', trait: 'suburban_cozy', signatureSfx: 'vintage_propeller' },
  bethpage: { foundedYear: 1936, era: 'midcentury_boom', trait: 'aviation_rail', signatureSfx: 'vintage_propeller' },
  'old-bethpage': { foundedYear: 1865, era: 'colonial_1600s', trait: 'academic_historic', signatureSfx: 'church_bell' },
  farmingdale: { foundedYear: 1904, era: 'midcentury_boom', trait: 'aviation_rail', signatureSfx: 'vintage_propeller' },
  'east-farmingdale': { foundedYear: 1928, era: 'midcentury_boom', trait: 'aviation_rail', signatureSfx: 'vintage_propeller' },
  calverton: { foundedYear: 1954, era: 'midcentury_boom', trait: 'aviation_rail', signatureSfx: 'vintage_propeller' },
  'long-beach': { foundedYear: 1922, era: 'midcentury_boom', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'cherry-grove': { foundedYear: 1936, era: 'midcentury_boom', trait: 'nightlife_arts', signatureSfx: 'harbor_bell' },
  'fire-island-pines': { foundedYear: 1953, era: 'midcentury_boom', trait: 'nightlife_arts', signatureSfx: 'foghorn' },
  massapequa: { foundedYear: 1891, era: 'midcentury_boom', trait: 'suburban_cozy', signatureSfx: 'lirr_chime' },
  'massapequa-park': { foundedYear: 1931, era: 'midcentury_boom', trait: 'suburban_cozy', signatureSfx: 'duck_pond' },
  wantagh: { foundedYear: 1891, era: 'midcentury_boom', trait: 'suburban_cozy', signatureSfx: 'lirr_chime' },
  seaford: { foundedYear: 1868, era: 'midcentury_boom', trait: 'harbor_village', signatureSfx: 'harbor_bell' },
  bellmore: { foundedYear: 1867, era: 'midcentury_boom', trait: 'suburban_cozy', signatureSfx: 'lirr_chime' },
  merrick: { foundedYear: 1867, era: 'midcentury_boom', trait: 'suburban_cozy', signatureSfx: 'lirr_chime' },
  lindenhurst: { foundedYear: 1870, era: 'midcentury_boom', trait: 'harbor_village', signatureSfx: 'lirr_chime' },
  'west-islip': { foundedYear: 1952, era: 'midcentury_boom', trait: 'suburban_cozy', signatureSfx: 'harbor_bell' },
  'east-meadow': { foundedYear: 1948, era: 'midcentury_boom', trait: 'suburban_cozy', signatureSfx: 'vintage_propeller' },
  plainview: { foundedYear: 1950, era: 'midcentury_boom', trait: 'suburban_cozy', signatureSfx: 'none' },
  syosset: { foundedYear: 1951, era: 'midcentury_boom', trait: 'suburban_cozy', signatureSfx: 'lirr_chime' },
  commack: { foundedYear: 1953, era: 'midcentury_boom', trait: 'suburban_cozy', signatureSfx: 'none' },
  'dix-hills': { foundedYear: 1954, era: 'midcentury_boom', trait: 'suburban_cozy', signatureSfx: 'none' },
  bohemia: { foundedYear: 1855, era: 'midcentury_boom', trait: 'aviation_rail', signatureSfx: 'vintage_propeller' },

  // ===== MODERN RAIL, TECH & COMMUTER HUBS =====
  hicksville: { foundedYear: 1834, era: 'modern_hub', trait: 'aviation_rail', signatureSfx: 'lirr_chime' },
  ronkonkoma: { foundedYear: 1843, era: 'modern_hub', trait: 'folklore_eerie', signatureSfx: 'lirr_chime' },
  hauppauge: { foundedYear: 1958, era: 'modern_hub', trait: 'aviation_rail', signatureSfx: 'lirr_chime' },
  melville: { foundedYear: 1960, era: 'modern_hub', trait: 'aviation_rail', signatureSfx: 'lirr_chime' },
  upton: { foundedYear: 1947, era: 'modern_hub', trait: 'academic_historic', signatureSfx: 'lirr_chime' },
  uniondale: { foundedYear: 1952, era: 'modern_hub', trait: 'nightlife_arts', signatureSfx: 'vintage_propeller' },
  'lake-grove': { foundedYear: 1968, era: 'modern_hub', trait: 'suburban_cozy', signatureSfx: 'none' },
  'huntington-station': { foundedYear: 1867, era: 'modern_hub', trait: 'aviation_rail', signatureSfx: 'lirr_chime' },
  'port-jefferson-station': { foundedYear: 1873, era: 'modern_hub', trait: 'aviation_rail', signatureSfx: 'lirr_chime' },
  'central-islip': { foundedYear: 1873, era: 'modern_hub', trait: 'aviation_rail', signatureSfx: 'lirr_chime' },
  'deer-park': { foundedYear: 1842, era: 'modern_hub', trait: 'aviation_rail', signatureSfx: 'lirr_chime' },
  'valley-stream': { foundedYear: 1925, era: 'modern_hub', trait: 'aviation_rail', signatureSfx: 'lirr_chime' },
  lynbrook: { foundedYear: 1911, era: 'modern_hub', trait: 'aviation_rail', signatureSfx: 'lirr_chime' },
  'floral-park': { foundedYear: 1908, era: 'modern_hub', trait: 'suburban_cozy', signatureSfx: 'lirr_chime' },
  'new-hyde-park': { foundedYear: 1927, era: 'modern_hub', trait: 'aviation_rail', signatureSfx: 'lirr_chime' },
  'great-neck-plaza': { foundedYear: 1930, era: 'modern_hub', trait: 'nightlife_arts', signatureSfx: 'lirr_chime' },

  // ===== ICONIC BEACHES, FARMS, VINEYARDS & LANDMARKS =====
  'jones-beach-state-park': { foundedYear: 1929, era: 'midcentury_boom', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'robert-moses-state-park': { foundedYear: 1908, era: 'midcentury_boom', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'long-beach-boardwalk': { foundedYear: 1914, era: 'gilded_age', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'coopers-beach': { foundedYear: 1882, era: 'gilded_age', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'sunken-meadow-state-park': { foundedYear: 1928, era: 'midcentury_boom', trait: 'surf_boardwalk', signatureSfx: 'harbor_bell' },
  'smith-point-county-park': { foundedYear: 1959, era: 'midcentury_boom', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'ditch-plains-beach': { foundedYear: 1962, era: 'midcentury_boom', trait: 'surf_boardwalk', signatureSfx: 'lighthouse_wind' },
  'cupsogue-beach': { foundedYear: 1966, era: 'midcentury_boom', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'orient-beach-state-park': { foundedYear: 1929, era: 'midcentury_boom', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'tobay-beach': { foundedYear: 1932, era: 'midcentury_boom', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'cedar-beach': { foundedYear: 1932, era: 'midcentury_boom', trait: 'surf_boardwalk', signatureSfx: 'harbor_bell' },
  'gilgo-beach': { foundedYear: 1930, era: 'midcentury_boom', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'main-beach-east-hampton': { foundedYear: 1898, era: 'gilded_age', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'mecox-beach': { foundedYear: 1656, era: 'colonial_1600s', trait: 'surf_boardwalk', signatureSfx: 'foghorn' },
  'crab-meadow-beach': { foundedYear: 1929, era: 'midcentury_boom', trait: 'surf_boardwalk', signatureSfx: 'harbor_bell' },

  'brightwaters-farms': { foundedYear: 1955, era: 'midcentury_boom', trait: 'vineyard_farm', signatureSfx: 'duck_pond' },
  'harbes-family-farm': { foundedYear: 1989, era: 'modern_hub', trait: 'vineyard_farm', signatureSfx: 'carousel_organ' },
  'white-post-farms': { foundedYear: 1960, era: 'midcentury_boom', trait: 'vineyard_farm', signatureSfx: 'duck_pond' },
  'lewin-farms': { foundedYear: 1948, era: 'midcentury_boom', trait: 'vineyard_farm', signatureSfx: 'none' },
  'schmitts-family-farm': { foundedYear: 1952, era: 'midcentury_boom', trait: 'vineyard_farm', signatureSfx: 'none' },
  'waterdrinker-family-farm': { foundedYear: 1980, era: 'midcentury_boom', trait: 'vineyard_farm', signatureSfx: 'none' },
  'wickhams-fruit-farm': { foundedYear: 1661, era: 'colonial_1600s', trait: 'vineyard_farm', signatureSfx: 'church_bell' },
  'sang-lee-farms': { foundedYear: 1987, era: 'modern_hub', trait: 'vineyard_farm', signatureSfx: 'none' },
  'briermere-farms': { foundedYear: 1961, era: 'midcentury_boom', trait: 'vineyard_farm', signatureSfx: 'none' },
  'hanks-pumpkintown': { foundedYear: 1985, era: 'midcentury_boom', trait: 'vineyard_farm', signatureSfx: 'carousel_organ' },
  'wolffer-estate-vineyard': { foundedYear: 1988, era: 'gilded_age', trait: 'vineyard_farm', signatureSfx: 'church_bell' },
  'bedell-cellars': { foundedYear: 1980, era: 'midcentury_boom', trait: 'vineyard_farm', signatureSfx: 'none' },
  'kontokosta-winery': { foundedYear: 2002, era: 'modern_hub', trait: 'vineyard_farm', signatureSfx: 'harbor_bell' },
  'macari-vineyards': { foundedYear: 1995, era: 'modern_hub', trait: 'vineyard_farm', signatureSfx: 'none' },
  'pindar-vineyards': { foundedYear: 1979, era: 'midcentury_boom', trait: 'vineyard_farm', signatureSfx: 'none' },

  'montauk-point-lighthouse': { foundedYear: 1796, era: 'maritime_1800s', trait: 'folklore_eerie', signatureSfx: 'lighthouse_wind' },
  'fire-island-lighthouse': { foundedYear: 1858, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'foghorn' },
  'horton-point-lighthouse': { foundedYear: 1857, era: 'maritime_1800s', trait: 'harbor_village', signatureSfx: 'lighthouse_wind' },
  'the-big-duck-flanders': { foundedYear: 1931, era: 'midcentury_boom', trait: 'vineyard_farm', signatureSfx: 'duck_pond' },
  'oheka-castle': { foundedYear: 1919, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'old-westbury-gardens': { foundedYear: 1906, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'vanderbilt-museum-planetarium': { foundedYear: 1910, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'harbor_bell' },
  'planting-fields-arboretum': { foundedYear: 1918, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'sagamore-hill': { foundedYear: 1885, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'church_bell' },
  'caumsett-state-park': { foundedYear: 1921, era: 'gilded_age', trait: 'harbor_village', signatureSfx: 'lighthouse_wind' },
  'connetquot-river-state-park': { foundedYear: 1866, era: 'maritime_1800s', trait: 'academic_historic', signatureSfx: 'duck_pond' },
  'caleb-smith-state-park': { foundedYear: 1751, era: 'colonial_1600s', trait: 'academic_historic', signatureSfx: 'duck_pond' },
  'bayard-cutting-arboretum': { foundedYear: 1887, era: 'gilded_age', trait: 'academic_historic', signatureSfx: 'duck_pond' },
  'kings-park-psychiatric-center': { foundedYear: 1885, era: 'maritime_1800s', trait: 'folklore_eerie', signatureSfx: 'church_bell' },
  'belmont-park': { foundedYear: 1905, era: 'gilded_age', trait: 'nightlife_arts', signatureSfx: 'church_bell' },
};

// Deterministic hash for consistent fallback founding years when not explicitly listed
function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const TOWNSHIP_BASE_YEAR = {
  Southold: 1640,
  Southampton: 1640,
  Hempstead: 1643,
  'North Hempstead': 1644,
  'East Hampton': 1648,
  'Shelter Island': 1652,
  Huntington: 1653,
  'Oyster Bay': 1653,
  Brookhaven: 1655,
  Smithtown: 1665,
  Islip: 1683,
  Babylon: 1872,
  Riverhead: 1792,
  'City of Glen Cove': 1668,
  'City of Long Beach': 1922,
};

/**
 * Resolves full Town DNA (`foundedYear`, `era`, `trait`, `signatureSfx`) for any station,
 * using explicit station properties -> curated historical registry -> smart biome/township defaults.
 */
export function resolveTownDna(station) {
  const curated = TOWN_DNA_OVERRIDES[station.id] || {};
  const h = hashStr(station.id || station.name || 'li16');
  const biome = station.biome || 'south_shore_bay';
  const cat = station.category || 'town';

  // Smart Era fallback
  let defaultEra = 'midcentury_boom';
  if (biome === 'north_shore_gold_coast') {
    defaultEra = h % 3 === 0 ? 'colonial_1600s' : 'gilded_age';
  } else if (biome === 'north_fork_pastoral') {
    defaultEra = h % 2 === 0 ? 'colonial_1600s' : 'maritime_1800s';
  } else if (biome === 'east_end_montauk') {
    defaultEra = h % 2 === 0 ? 'colonial_1600s' : 'maritime_1800s';
  } else if (biome === 'south_shore_bay' || biome === 'barrier_beach' || biome === 'beach_overworld') {
    defaultEra = h % 3 === 0 ? 'maritime_1800s' : 'midcentury_boom';
  } else if (biome === 'mid_island_hub') {
    defaultEra = h % 2 === 0 ? 'midcentury_boom' : 'modern_hub';
  } else if (biome === 'landmark_sanctuary') {
    defaultEra = 'gilded_age';
  } else if (biome === 'farm_harvest') {
    defaultEra = 'midcentury_boom';
  }

  const era = station.era || curated.era || defaultEra;

  // Smart Trait fallback
  let defaultTrait = 'suburban_cozy';
  if (cat === 'beach' || biome === 'barrier_beach' || biome === 'beach_overworld') {
    defaultTrait = 'surf_boardwalk';
  } else if (cat === 'farm' || biome === 'farm_harvest' || biome === 'north_fork_pastoral') {
    defaultTrait = 'vineyard_farm';
  } else if (cat === 'landmark' || biome === 'landmark_sanctuary') {
    defaultTrait = 'folklore_eerie';
  } else if (biome === 'north_shore_gold_coast') {
    defaultTrait = h % 2 === 0 ? 'academic_historic' : 'harbor_village';
  } else if (biome === 'south_shore_bay' || biome === 'east_end_montauk') {
    defaultTrait = h % 3 === 0 ? 'suburban_cozy' : 'harbor_village';
  } else if (biome === 'mid_island_hub') {
    defaultTrait = h % 2 === 0 ? 'aviation_rail' : 'suburban_cozy';
  }

  const trait = station.trait || curated.trait || defaultTrait;

  // Smart Signature SFX fallback
  let defaultSfx = 'none';
  if (trait === 'surf_boardwalk') defaultSfx = h % 2 === 0 ? 'foghorn' : 'lighthouse_wind';
  else if (trait === 'harbor_village') defaultSfx = h % 2 === 0 ? 'harbor_bell' : 'duck_pond';
  else if (trait === 'aviation_rail') defaultSfx = era === 'midcentury_boom' ? 'vintage_propeller' : 'lirr_chime';
  else if (trait === 'academic_historic' || trait === 'folklore_eerie') defaultSfx = 'church_bell';
  else if (trait === 'vineyard_farm') defaultSfx = h % 3 === 0 ? 'duck_pond' : 'none';
  else if (trait === 'nightlife_arts') defaultSfx = 'harbor_bell';
  else if (era === 'modern_hub') defaultSfx = 'lirr_chime';
  else if (era === 'colonial_1600s') defaultSfx = 'church_bell';

  const signatureSfx = station.signatureSfx || curated.signatureSfx || defaultSfx;

  // Smart Founded Year fallback aligned with era & township history
  let defaultYear;
  if (era === 'colonial_1600s') {
    const base = TOWNSHIP_BASE_YEAR[station.township] || 1655;
    defaultYear = Math.min(1698, Math.max(1640, base + (h % 28)));
  } else if (era === 'maritime_1800s') {
    defaultYear = 1820 + (h % 74);
  } else if (era === 'gilded_age') {
    defaultYear = 1895 + (h % 36);
  } else if (era === 'midcentury_boom') {
    defaultYear = 1946 + (h % 18);
  } else {
    defaultYear = 1954 + (h % 22);
  }

  const foundedYear = Number(station.foundedYear || curated.foundedYear || defaultYear);

  return {
    foundedYear,
    era,
    trait,
    signatureSfx,
  };
}
