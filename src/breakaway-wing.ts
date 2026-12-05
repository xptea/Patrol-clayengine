import { scene } from "clay";
import { Group, Mesh, Quaternion, Vector3 } from "three";
import { Panels } from "./airframe";
import { groundHeight } from "./world";

export class BreakawayWing {
    readonly group = new Group();
    readonly skin: Mesh;
    private readonly centre: Vector3;
    private readonly velocity = new Vector3();
    private age = 0;
    attached = true;

    constructor(panels: Panels, private readonly side: number, private readonly aircraft: Group,
        private readonly collider: Mesh) {
        this.centre = new Vector3(side * 4.4, 0, 2.2);
        const paint = panels.mesh(), ink = panels.inkMesh();
        this.skin = new Mesh(paint.geometry, paint.material);
        paint.position.copy(this.centre).multiplyScalar(-1);
        ink.position.copy(paint.position);
        this.group.name = side < 0 ? "Rook port wing" : "Rook starboard wing";
        this.group.add(ink);
        this.group.add(paint);
        this.attach();
    }

    attach(): void {
        this.aircraft.add(this.group);
        this.collider.add(this.skin);
        this.group.position.copy(this.centre);
        this.group.quaternion.identity();
        this.group.visible = true;
        this.attached = true;
    }

    detach(position: Vector3, rotation: Quaternion, velocity: Vector3): void {
        if (!this.attached) return;
        this.attached = false;
        this.collider.remove(this.skin);
        scene.add(this.group);
        this.group.quaternion.copy(rotation);
        this.group.position.copy(this.centre).applyQuaternion(rotation).add(position);
        this.velocity.set(7 * this.side, 2, 1).applyQuaternion(rotation).add(velocity);
        this.age = 0;
    }

    step(dt: number): void {
        if (this.attached || !this.group.visible) return;
        this.age += dt;
        this.velocity.y -= 24 * dt;
        this.group.position.addScaledVector(this.velocity, dt);
        this.group.rotateZ(this.side * 2.3 * dt);
        this.group.rotateX(1.1 * dt);
        const p = this.group.position;
        this.group.visible = this.age < 9 && p.y > groundHeight(p.x, p.z);
    }
}
