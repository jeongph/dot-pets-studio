import { v3 } from '../spec/index.ts';
import { StudioError } from '../studio/errors.ts';
import { inspectFiles, type DecodeSheet } from '../studio/inspect.ts';
import { createManifest, MANIFEST_FILE, serializeManifest, SPRITESHEET_FILE } from '../studio/manifest.ts';
import { packPetZip, textEntry, unpackPetZip } from '../studio/pet-zip.ts';
import type { RgbaImage } from '../studio/raster.ts';
import type { Report } from '../studio/report.ts';
import { describe, petId, type PetRecipe } from './recipe.ts';
import { renderSheet } from './render.ts';

/** 무손실 WebP를 만들고 다시 읽는 방법. 브라우저와 테스트가 저마다 준비해 넘긴다. */
export interface WebpCodec {
  encode(image: RgbaImage): Promise<Uint8Array>;
  decode: DecodeSheet;
}

export interface PackedPet {
  id: string;
  fileName: string;
  zip: Uint8Array;
  report: Report;
}

/** 시트를 그려 ZIP으로 묶고, 그 ZIP을 다시 풀어 로컬 도구와 같은 검사를 거친다. */
export async function packPet(recipe: PetRecipe, codec: WebpCodec): Promise<PackedPet> {
  const id = petId(recipe);
  const manifest = createManifest({ id, displayName: recipe.name, description: describe(recipe), specVersion: v3.version });
  const zip = packPetZip({
    folder: id,
    entries: new Map([
      [MANIFEST_FILE, textEntry(serializeManifest(manifest))],
      [SPRITESHEET_FILE, await codec.encode(renderSheet(recipe))],
    ]),
  });
  const report = await inspectFiles(unpackPetZip(zip), v3.version, id, codec.decode);
  const errors = report.issues.filter((issue) => issue.severity === 'error');
  if (errors.length > 0) throw new StudioError(`만든 파일이 규격 검사를 통과하지 못했습니다. ${errors[0]!.message}`);
  return { id, fileName: `${id}.zip`, zip, report };
}
