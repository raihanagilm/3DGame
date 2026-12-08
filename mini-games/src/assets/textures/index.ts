// Cache CanvasTexture singleton milik user (dari monsterTextures.ts asli),
// dipertahankan apa adanya di folder monsters/base dan diekspor ulang di sini
// sebagai titik akses tekstur terpusat proyek Game/.
export {
  getStoneMagmaTexture,
  getMonsterSkinTexture,
  getCyclopsEyeTexture,
  getLavaCrackleTexture,
  getBatWingTexture,
} from '../monsters/base/monsterTextures';
export { getBatikSleeveTexture } from '../characters/raka/rakaTextures';
