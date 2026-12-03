// Supplier colors copied from the printed inventory list.
//   h  = dark header      s  = light category row   st = category text
//   a / b = the two alternating ("striped") product row colors
export type Palette = { h: string; s: string; st: string; a: string; b: string };

const PALETTES: Record<string, Palette> = {
  Omar: { h: '#2E7D32', s: '#C8E6C9', st: '#1B5E20', a: '#E8F5E9', b: '#CFE8D1' },
  'Restaurant Depot': { h: '#1F3864', s: '#B4C6E7', st: '#1F3864', a: '#EAF0FA', b: '#D2DEF2' },
  Sysco: { h: '#9C2B2B', s: '#F4C7C3', st: '#7A1F1F', a: '#FCEBEA', b: '#F5D2CF' },
  Costco: { h: '#5E35B1', s: '#D1C4E9', st: '#4527A0', a: '#EDE7F6', b: '#D9CEEF' },
  Company: { h: '#C76A00', s: '#FFD9A8', st: '#8A4500', a: '#FFF1DF', b: '#FFE1BD' },
  Online: { h: '#424242', s: '#D5D5D5', st: '#212121', a: '#F2F2F2', b: '#DFDFDF' },
};

const FALLBACK: Palette = PALETTES['Restaurant Depot'];

// Same order as the printed list.
export const SUPPLIER_ORDER = ['Omar', 'Restaurant Depot', 'Sysco', 'Costco', 'Company', 'Online'];

export function supplierPalette(name: string): Palette {
  return PALETTES[name] ?? FALLBACK;
}
