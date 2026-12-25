import type { CharacterConfig } from './character.ts';

export const MANIFEST_FILE = 'pet.json';
export const SPRITESHEET_FILE = 'spritesheet.webp';

export interface PetManifest {
  id: string;
  displayName: string;
  description: string;
  spriteVersionNumber: number;
  spritesheetPath: string;
}

export function createManifest(config: Pick<CharacterConfig, 'id' | 'displayName' | 'description' | 'specVersion'>): PetManifest {
  return {
    id: config.id,
    displayName: config.displayName,
    description: config.description,
    spriteVersionNumber: config.specVersion,
    spritesheetPath: SPRITESHEET_FILE,
  };
}

export function serializeManifest(manifest: PetManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}
