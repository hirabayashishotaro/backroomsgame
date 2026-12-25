/** Model and description of anything the journal or the bestiary remembers. */
import type * as THREE from 'three';
import { bossDef, bossFromKey } from './bossDefs';
import { buildBossMesh } from './bossModels';
import type { ChimeraGenome } from './chimera';
import { midFromKey, MIDS } from './midDefs';
import { buildMidMesh } from './midModels';
import { ENTITIES, type EntityKind } from './entityDefs';
import { buildChimeraMesh, buildEntityMesh } from './models';

interface Creature {
  key: string;
  kind: string;
  genome?: unknown;
}

export function creatureMesh(c: Creature): THREE.Group {
  const boss = bossFromKey(c.key);
  if (boss) return buildBossMesh(boss);
  const mid = midFromKey(c.key);
  if (mid) return buildMidMesh(mid);
  return c.genome ? buildChimeraMesh(c.genome as ChimeraGenome) : buildEntityMesh(c.kind as EntityKind);
}

export function creatureHint(c: Creature): string {
  const boss = bossFromKey(c.key);
  if (boss) return bossDef(boss).hint;
  const mid = midFromKey(c.key);
  if (mid) return MIDS[mid].hint;
  return c.genome ? (c.genome as ChimeraGenome).hint : (ENTITIES[c.kind as EntityKind]?.hint ?? '');
}
