(function (root) {
  const IDS = ['GT7102', 'GT7104', 'GT7106', 'GT7108', 'GT7110', 'GT7112', 'GT7116', 'GT7120', 'GT7125', 'GT7130', 'GT7135', 'GT7140'];
  const H = [0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.6, 2.0, 2.5, 3.0, 3.5, 4.0];
  const PEEL = {
    paint: {
      immediate: [6.9, 8.5, 9.4, 10.2, 10.8, 11.4, 12.4, 12.7, 13.4, 13.8, 14.8, 15.3],
      normal: [8.2, 11.0, 11.5, 12.6, 13.7, 14.9, 16.1, 17.4, 19.2, 21.2, 23.5, 25.3],
      high: [5.2, 6.1, 7.0, 7.5, 7.7, 8.1, 8.4, 8.6, 9.0, 9.4, 9.4, 9.6],
      aging: [12.7, 14.2, 15.8, 17.4, 18.2, 19.7, 22.2, 24.5, 26.8, 29.6, 31.4, 32.1],
      water: [9.9, 12.1, 13.5, 15.3, 15.9, 16.5, 19.3, 21.2, 23.5, 25.7, 27.2, 28.9]
    },
    pvc: {
      immediate: [10.5, 12.0, 13.0, 14.2, 15.5, 16.9, 19.2, 20.9, 23.5, 24.3, 24.6, 25.8],
      normal: [11.8, 12.8, 13.8, 14.7, 16.0, 17.0, 19.2, 21.0, 23.3, 24.5, 25.1, 25.9],
      high: [5.5, 6.2, 7.2, 8.1, 8.3, 8.5, 9.3, 9.5, 9.7, 10.2, 10.5, 10.5],
      aging: [4.0, 8.0, 10.9, 13.4, 15.0, 16.2, 18.6, 20.5, 23.2, 26.0, 29.0, 31.1],
      water: [9.1, 10.8, 12.5, 14.0, 15.0, 16.2, 18.6, 20.3, 22.1, 24.8, 27.0, 28.7]
    }
  };
  const SHEAR = {
    immediate: [0.84, 0.75, 0.73, 0.70, 0.66, 0.61, 0.56, 0.52, 0.48, 0.47, 0.45, 0.45],
    normal: [0.86, 0.79, 0.75, 0.71, 0.65, 0.61, 0.56, 0.52, 0.49, 0.47, 0.45, 0.45],
    high: [0.28, 0.24, 0.23, 0.22, 0.21, 0.20, 0.19, 0.18, 0.17, 0.16, 0.15, 0.15],
    water: [0.84, 0.75, 0.71, 0.67, 0.63, 0.58, 0.53, 0.49, 0.47, 0.46, 0.44, 0.42],
    gasoline: [0.83, 0.75, 0.72, 0.69, 0.63, 0.60, 0.52, 0.48, 0.47, 0.45, 0.44, 0.44],
    wax: [0.75, 0.69, 0.64, 0.61, 0.58, 0.53, 0.47, 0.43, 0.40, 0.40, 0.39, 0.38]
  };
  const pick = (table, i) => Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v[i]]));
  const TAPES = IDS.map((id, i) => ({
    id, h: H[i], color: i < 9 ? 'グレー' : '白',
    peel: { paint: pick(PEEL.paint, i), pvc: pick(PEEL.pvc, i) },
    shear: pick(SHEAR, i)
  }));
  const CONDITIONS = [
    { id: 'immediate', name: '直後（23°C・20分）' },
    { id: 'normal', name: '常態（23°C・24時間）' },
    { id: 'high', name: '高温（80°C）' },
    { id: 'aging', name: '熱老化（80°C・336時間）' },
    { id: 'water', name: '温水（40°C・336時間）' }
  ];
  const MATERIALS = [
    { id: 'PP', name: 'PP', E: 1400, nu: 0.42 },
    { id: 'ABS', name: 'ABS', E: 2300, nu: 0.35 },
    { id: 'PC', name: 'PC', E: 2400, nu: 0.37 },
    { id: 'PMMA', name: 'PMMA（アクリル）', E: 3300, nu: 0.37 },
    { id: 'PCABS', name: 'PC/ABS', E: 2350, nu: 0.37 },
    { id: 'PA6', name: 'PA6（吸湿後）', E: 1000, nu: 0.39 },
    { id: 'POM', name: 'POM', E: 2700, nu: 0.35 },
    { id: 'PS', name: 'PS', E: 3300, nu: 0.35 },
    { id: 'PVC', name: 'PVC（硬質）', E: 3000, nu: 0.38 },
    { id: 'PBT', name: 'PBT', E: 2500, nu: 0.39 },
    { id: 'custom', name: '任意（弾性率を入れる）', E: null, nu: null },
    { id: 'rigid', name: '剛体（曲がらない）', E: Infinity, nu: 0 }
  ];
  const ALLOW = [
    { id: 'static', name: '静荷重 1.7 kPa（常に掛かる力）', kPa: 1.7 },
    { id: 'dynamic', name: '動荷重 85 kPa（短時間の力）', kPa: 85 },
    { id: 'custom', name: '任意', kPa: null }
  ];
  const data = { TAPES, CONDITIONS, MATERIALS, ALLOW };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.TAPE_DATA = data;
})(typeof self !== 'undefined' ? self : this);
