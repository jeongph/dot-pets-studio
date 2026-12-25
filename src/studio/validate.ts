import { inspectFiles } from './inspect.ts';
import type { PetFiles } from './pet-zip.ts';
import type { Report } from './report.ts';
import { decodeImage } from './webp.ts';

/** Node에서 쓰는 검사. 규칙은 inspect.ts에 있고 화면과 웹 버전도 같은 것을 쓴다. */
export function validatePet(pet: PetFiles, fallbackVersion: number, expectedId: string): Promise<Report> {
  return inspectFiles(pet, fallbackVersion, expectedId, decodeImage);
}
