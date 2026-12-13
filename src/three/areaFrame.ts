import * as THREE from 'three';

/**
 * Where the area being built sits in the scene. Ground, road, water and
 * street shaders sample area-local textures (road masks, depth masks) by
 * position, and a neighbour's world is drawn offset by one area width, so
 * they subtract their slot's origin. The renderer points `origin` at the
 * slot it is building; materials keep the Vector2 they were made with, and
 * the renderer moves it when the slot is shown somewhere else.
 */
export const areaFrame = { origin: new THREE.Vector2() };
