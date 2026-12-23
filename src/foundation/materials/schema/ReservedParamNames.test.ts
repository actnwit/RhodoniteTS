import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { Component } from '../../core/Component';
import { RenderBackend } from '../../definitions/RenderBackend';
import { Engine } from '../../system/Engine';
import { _getReservedParamNames } from './ReservedParamNames';

/** The names X of the functions `get_X` that the sources of a directory define (not the generated `get_${...}`). */
function findGetterDefinitions(directory: string): string[] {
  const definition = /(?:\bfn|\b(?:float|int|uint|bool|[biu]?vec[234]|mat[234](?:x[234])?))\s+get_(\w+)\s*\(/g;
  return readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter(file => /\.(glsl|wgsl|vert|frag|ts)$/.test(file) && !file.endsWith('.test.ts'))
    .flatMap(file => [...readFileSync(join(directory, file), 'utf8').matchAll(definition)].map(match => match[1]));
}

test('the reserved parameter names are the getters that the shaders of the engine have', async () => {
  const engine = await Engine.init({
    backend: RenderBackend.None,
    canvas: document.createElement('canvas'),
    notToDisplayRnInfoAtInit: true,
  });
  const names = new Set<string>();
  for (const members of Component.getMemberInfo(engine).values()) {
    for (const name of members.keys()) {
      names.add(name);
    }
  }
  for (const { semantic } of engine.globalDataRepository.getPropertyTable()) {
    names.add(semantic);
  }
  for (const name of [...findGetterDefinitions('./src/webgl'), ...findGetterDefinitions('./src/webgpu')]) {
    names.add(name);
  }

  // Each source was found, so that the comparison cannot pass because one of them is empty.
  expect([...names]).toEqual(expect.arrayContaining(['lightDirection', 'time', 'radiance', 'position']));
  expect(_getReservedParamNames().toSorted()).toEqual([...names].sort());
});
