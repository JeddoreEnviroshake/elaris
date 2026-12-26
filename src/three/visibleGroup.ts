import * as THREE from 'three';

/** For self-contained scenery and rigs. Three normally updates every descendant
 * even when a group is invisible. Refresh the subtree the first time it can
 * be seen again, including after movement of a parent area. Explicit position
 * queries still use updateWorldMatrix and shader warm-up can traverse it. */
export class VisibleGroup extends THREE.Group {
  override updateMatrixWorld(force?: boolean): void {
    if (!this.visible) {
      this.matrixWorldNeedsUpdate = true;
      return;
    }
    super.updateMatrixWorld(force);
  }
}
