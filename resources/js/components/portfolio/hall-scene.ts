import * as THREE from 'three';

/** Where the visitor stands: the entrance, before a screen, or at the door. */
export type Stop = 'entrance' | number | 'door';

export type HallOptions = {
    pictures: { src: string | null; name: string }[];
    /** A photo to hang in the lit door, whose light stays as a frame around it. */
    portrait?: string | null;
    /** The colours of the page around it, and of the door. */
    colors: { room: string; text: string; lamp: string; door: string };
    /** A bright gallery on light pages, a dark one lit by its door otherwise. */
    day: boolean;
    /** Wall of the first screen as seen by the visitor: 1 right, -1 left. */
    side: 1 | -1;
    still: boolean;
    pointer: boolean;
    /** Moves the hall off centre, as a share of the canvas, when something stands beside it. */
    aside?: number;
    /** Without these the hall is only looked at. */
    onEnter?: (index: number) => void;
    onDoor?: () => void;
};

const PICTURE = { width: 4.5, height: 3.125, y: 2.55 };
const DOOR = { width: 4.6, height: 5.6 };
const STEP = 3.6;
const TURN = 0.62;
const WALL = 7.4;
const CEILING = 6.6;

const damp = THREE.MathUtils.damp;
const lerp = THREE.MathUtils.lerp;

function drawn(
    width: number,
    height: number,
    draw: (pen: CanvasRenderingContext2D) => void,
) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d')!);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
}

/** Soft light, stretched over floors and walls instead of a bloom pass. */
const softLight = () =>
    drawn(128, 128, (pen) => {
        const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
        fade.addColorStop(0, '#fff');
        fade.addColorStop(0.35, '#777');
        fade.addColorStop(0.7, '#1c1c1c');
        fade.addColorStop(1, '#000');
        pen.fillStyle = fade;
        pen.fillRect(0, 0, 128, 128);
    });

/** A screen without a picture shows the project's name. */
const nameplate = (name: string, back: string, ink: string) =>
    drawn(1024, 711, (pen) => {
        pen.fillStyle = back;
        pen.fillRect(0, 0, 1024, 711);
        pen.fillStyle = ink;
        pen.font = '600 64px "IBM Plex Sans Arabic", sans-serif';
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        pen.fillText(name, 512, 355, 900);
    });

/** Decoded off the main thread, so walking stays smooth while pictures arrive. */
async function fetchPicture(src: string, width: number, signal: AbortSignal) {
    const response = await fetch(src, { signal });

    if (!response.ok) {
        throw new Error(`Picture ${response.status}`);
    }

    const bitmap = await createImageBitmap(await response.blob(), {
        imageOrientation: 'flipY',
        resizeWidth: width,
        resizeQuality: 'high',
    });
    const texture = new THREE.Texture(bitmap);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    texture.needsUpdate = true;

    return texture;
}

type Pose = {
    at: THREE.Vector3;
    look: THREE.Vector3;
    /** How far the picture moves off centre, as a share of the canvas. */
    x: number;
    y: number;
};

export function createHall(canvas: HTMLCanvasElement, options: HallOptions) {
    const { day, colors } = options;
    const room = new THREE.Color(colors.room);
    const text = new THREE.Color(colors.text);
    const doorColor = new THREE.Color(colors.door);
    const shaded = (amount: number) => room.clone().lerp(text, amount);
    const lamp = new THREE.Color(colors.lamp);

    if (!day) {
        // A deep accent still has to work as a lamp in the dark.
        const { h, s, l } = lamp.getHSL({ h: 0, s: 0, l: 0 });
        lamp.setHSL(h, s, Math.max(l, 0.4));
    }

    const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'low-power',
    });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    const scene = new THREE.Scene();
    scene.background = room;
    scene.fog = new THREE.Fog(room, 16, 64);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 140);

    const trash: { dispose(): void }[] = [renderer];
    const keep = <T extends { dispose(): void }>(item: T) => {
        trash.push(item);

        return item;
    };
    const glow = keep(softLight());
    /** In the dark, light adds to what is behind it; by day it is a tint or a shadow. */
    const light = (map: THREE.Texture = glow) =>
        keep(
            new THREE.MeshBasicMaterial({
                ...(day
                    ? { alphaMap: map }
                    : { map, blending: THREE.AdditiveBlending }),
                // In the dark the floor is painted over the light that lies on it.
                transparent: day,
                depthWrite: false,
                fog: false,
            }),
        );
    const shineOn = (
        material: THREE.MeshBasicMaterial,
        color: THREE.Color,
        power: number,
    ) => {
        material.color.copy(color);

        if (day) {
            material.opacity = power * 0.55;
        } else {
            material.color.multiplyScalar(power);
        }
    };
    /** A picture goes out into the black, or fades into its frame by day. */
    const lit = (material: THREE.MeshBasicMaterial, power: number) => {
        if (day) {
            material.opacity = power;
        } else {
            material.color.setScalar(power);
        }
    };
    const plane = keep(new THREE.PlaneGeometry(1, 1));
    const cube = keep(new THREE.BoxGeometry(1, 1, 1));
    const flat = (
        material: THREE.Material,
        width: number,
        height: number,
        x: number,
        y: number,
        z: number,
        parent: THREE.Object3D = scene,
    ) => {
        const mesh = new THREE.Mesh(plane, material);
        mesh.scale.set(width, height, 1);
        mesh.position.set(x, y, z);
        parent.add(mesh);

        return mesh;
    };

    const count = options.pictures.length;
    const lastZ = -Math.max(count - 1, 0) * STEP;
    const doorZ = lastZ - 16;
    const farBack = 22;

    // The building: by day its walls are the page, in the dark only the door lights them.
    const stone = keep(
        new THREE.MeshLambertMaterial({ color: day ? room : shaded(0.025) }),
    );
    const length = farBack - doorZ;
    const middle = (farBack + doorZ) / 2;

    for (const side of [-1, 1]) {
        const wall = flat(
            stone,
            length,
            CEILING,
            side * WALL,
            CEILING / 2,
            middle,
        );
        wall.rotation.y = (-side * Math.PI) / 2;
    }

    const ceiling = flat(stone, WALL * 2, length, 0, CEILING, middle);
    ceiling.rotation.x = Math.PI / 2;
    flat(stone, WALL * 2, CEILING, 0, CEILING / 2, doorZ - 0.3);

    const steps = Math.floor(length / STEP);
    const lampMaterial = keep(new THREE.MeshBasicMaterial({ color: lamp }));
    const lamps = new THREE.InstancedMesh(cube, lampMaterial, steps * 2);
    trash.push(lamps);
    const place = new THREE.Matrix4();

    for (let step = 0; step < steps; step++) {
        const z = doorZ + 1 + step * STEP;

        [-1, 1].forEach((side, index) => {
            place.makeScale(0.06, 0.05, 1.9);
            place.setPosition(side * 2.2, 0.03, z + STEP / 2);
            lamps.setMatrixAt(step * 2 + index, place);
        });
    }

    scene.add(lamps);

    // The door, its light on the hall, and a floor polished enough to mirror it.
    const doorMaterial = keep(new THREE.MeshBasicMaterial({ fog: false }));
    const door = flat(
        doorMaterial,
        DOOR.width,
        DOOR.height,
        0,
        DOOR.height / 2,
        doorZ,
    );
    const portrait = keep(
        new THREE.MeshBasicMaterial({
            fog: false,
            transparent: true,
            opacity: 0,
        }),
    );
    const portraitFace = flat(
        portrait,
        DOOR.width - 0.32,
        DOOR.height - 0.32,
        0,
        DOOR.height / 2,
        doorZ + 0.03,
    );
    portraitFace.visible = false;
    const halo = light();
    flat(halo, 19, 19, 0, DOOR.height / 2, doorZ - 0.1);
    flat(halo, 10, 11.5, 0, DOOR.height / 2, doorZ - 0.05);
    const spill = light();
    const pool = flat(spill, 9, 34, 0, 0.015, doorZ);
    pool.rotation.x = -Math.PI / 2;
    const beam = new THREE.PointLight(lamp, 30, 0, 0.9);
    beam.position.set(0, 3.2, doorZ + 2);
    scene.add(
        beam,
        day
            ? new THREE.HemisphereLight('#fff', room, Math.PI)
            : new THREE.HemisphereLight(text, '#000', 0.05),
    );

    const below = new THREE.Group();
    below.scale.y = -1;
    scene.add(below);
    // Drawn over the floor, or the door would turn grey in it.
    const doorMirror = light(
        keep(
            drawn(4, 128, (pen) => {
                const fade = pen.createLinearGradient(0, 128, 0, 0);
                fade.addColorStop(0, '#fff');
                fade.addColorStop(1, '#333');
                pen.fillStyle = fade;
                pen.fillRect(0, 0, 4, 128);
            }),
        ),
    );
    doorMirror.transparent = true;
    flat(doorMirror, DOOR.width, DOOR.height, 0, DOOR.height / 2, doorZ, below);
    const ground = day ? shaded(0.12) : room;
    const floor = flat(
        keep(
            new THREE.MeshBasicMaterial({
                color: ground,
                transparent: true,
                opacity: 0.84,
                depthWrite: false,
            }),
        ),
        WALL * 2,
        length,
        0,
        0,
        middle,
    );
    floor.rotation.x = -Math.PI / 2;
    floor.renderOrder = -1;

    const casing = keep(
        new THREE.MeshLambertMaterial({ color: shaded(day ? 0.3 : 0.02) }),
    );
    const screens = options.pictures.map((_, index) => {
        const side = (index % 2 ? -1 : 1) * options.side;
        const z = -index * STEP;
        const holder = new THREE.Group();
        holder.position.set(side * 4.6, PICTURE.y, z);
        holder.rotation.y = -side * TURN;
        scene.add(holder);
        const mirrored = holder.clone();
        below.add(mirrored);

        const part = (
            width: number,
            height: number,
            depth: number,
            x: number,
            y: number,
        ) => {
            const mesh = new THREE.Mesh(cube, casing);
            mesh.scale.set(width, height, depth);
            mesh.position.set(x, y, -0.09);
            holder.add(mesh);
        };
        part(PICTURE.width + 0.22, PICTURE.height + 0.22, 0.14, 0, 0);
        const rope = CEILING - PICTURE.y - PICTURE.height / 2;

        for (const x of [-1.8, 1.8]) {
            part(0.025, rope, 0.025, x, PICTURE.height / 2 + rope / 2);
        }

        const picture = keep(
            new THREE.MeshBasicMaterial({ transparent: day, fog: false }),
        );
        const mirror = keep(new THREE.MeshBasicMaterial({ transparent: day }));
        const around = light();
        const under = light();
        const face = flat(
            picture,
            PICTURE.width,
            PICTURE.height,
            0,
            0,
            0,
            holder,
        );
        // Under the floor, so the floor is painted over it.
        flat(
            mirror,
            PICTURE.width,
            PICTURE.height,
            0,
            0,
            0,
            mirrored,
        ).renderOrder = -2;
        flat(around, 9.5, 8, 0, 0, -0.4, holder);
        const shine = flat(
            under,
            7.5,
            6,
            side * 3.6,
            0.02 + index * 0.001,
            z + 1.4,
        );
        shine.rotation.x = -Math.PI / 2;

        return {
            side,
            face,
            center: holder.position,
            out: new THREE.Vector3(-side * Math.sin(TURN), 0, Math.cos(TURN)),
            picture,
            mirror,
            around,
            under,
            tint: new THREE.Color(),
            ready: false,
            power: 0,
        };
    });

    let { still } = options;
    let width = 1;
    let height = 1;
    let stops: Stop[] = ['entrance'];
    let position = 0;
    let hovered: number | null = null;
    let entering: number | null = null;
    let pressed = 0;
    let doorPower = 1;
    let wake = () => {};

    /** Stacked: picture above the text. Otherwise they stand side by side. */
    const stacked = () => width < 900;
    const aside = () => (stacked() ? 0 : (options.aside ?? 0));
    const spread = () => 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);

    const pose = (stop: Stop): Pose => {
        const view = spread();
        const aspect = width / height;

        if (typeof stop === 'number') {
            const screen = screens[stop];
            const share = stacked() ? 0.92 : 0.56;
            const tallest = stacked() ? 0.38 : 0.72;
            const away = Math.max(
                PICTURE.width / (share * view * aspect),
                PICTURE.height / (tallest * view),
            );

            return {
                at: screen.center.clone().addScaledVector(screen.out, away),
                look: screen.center.clone(),
                x: stacked() ? 0 : screen.side * 0.19,
                y: stacked() ? -0.22 : 0,
            };
        }

        if (stop === 'entrance') {
            return {
                at: new THREE.Vector3(0, 2.2, stacked() ? 15 : 11.5),
                look: new THREE.Vector3(0, 2.55, -21),
                x: aside(),
                // Beside a form the door is level; stacked, it rises above the form.
                y: stacked()
                    ? options.aside
                        ? -0.08
                        : 0.14
                    : options.aside
                      ? 0
                      : 0.13,
            };
        }

        if (stacked() && options.aside) {
            // Above a form there is room for the whole door, not for a close look.
            const middle = DOOR.height / 2;

            return {
                at: new THREE.Vector3(
                    0,
                    middle,
                    doorZ + DOOR.height / (0.33 * view),
                ),
                look: new THREE.Vector3(0, middle, doorZ),
                x: 0,
                y: -0.16,
            };
        }

        const share = Math.min(Math.max(480 / width, 0.34), 0.96);

        return {
            at: new THREE.Vector3(
                0,
                2.5,
                doorZ + DOOR.width / (share * view * aspect),
            ),
            look: new THREE.Vector3(0, 2.7, doorZ),
            x: aside(),
            y: aside() ? 0.06 : 0,
        };
    };

    /** So close to a screen that its picture is all there is. */
    const against = (index: number): Pose => {
        const screen = screens[index];
        const away = Math.min(
            PICTURE.width / (spread() * (width / height)),
            PICTURE.height / spread(),
        );

        return {
            at: screen.center.clone().addScaledVector(screen.out, away * 0.96),
            look: screen.center.clone(),
            x: 0,
            y: 0,
        };
    };

    const blend = (from: Pose, to: Pose, amount: number): Pose => ({
        at: from.at.lerp(to.at, amount),
        look: from.look.lerp(to.look, amount),
        x: lerp(from.x, to.x, amount),
        y: lerp(from.y, to.y, amount),
    });

    const pointer = new THREE.Vector2();
    const sway = new THREE.Vector2();
    const paint = () => {
        const from = Math.floor(position);
        const part = THREE.MathUtils.smootherstep(position - from, 0, 1);
        let view = pose(stops[from]);

        if (part > 0) {
            view = blend(view, pose(stops[from + 1]), part);
        }

        if (pressed > 0 && entering !== null) {
            view = blend(view, against(entering), pressed);
        }

        camera.position.copy(view.at);
        camera.position.x += sway.x * 0.35;
        camera.position.y -= sway.y * 0.15;
        camera.lookAt(view.look);
        camera.setViewOffset(
            width,
            height,
            -view.x * width,
            -view.y * height,
            width,
            height,
        );
        renderer.render(scene, camera);
    };

    const frame = (delta: number) => {
        let busy = false;
        const ease = (from: number, to: number, speed: number) => {
            if (still || Math.abs(from - to) < 0.0015) {
                return to;
            }

            busy = true;

            return damp(from, to, speed, delta);
        };
        const target = still ? Math.round(wanted) : wanted;
        position = ease(position, target, 7);
        pressed = ease(pressed, leaving ? 1 : 0, leaving ? 7 : 3.2);
        sway.x = ease(sway.x, still ? 0 : pointer.x, 3);
        sway.y = ease(sway.y, still ? 0 : pointer.y, 3);

        const near = stops[Math.round(position)];
        const reading = typeof near === 'number';
        doorPower = ease(doorPower, reading ? 0.12 : 1, 4);
        doorMaterial.color.set(day ? room : '#000').lerp(doorColor, doorPower);
        portrait.opacity = ease(
            portrait.opacity,
            portraitFace.visible ? doorPower : 0,
            3,
        );
        shineOn(halo, lamp, doorPower * 0.6);
        shineOn(doorMirror, lamp, doorPower * 0.55);
        shineOn(spill, lamp, doorPower * 0.42);
        beam.intensity = (4 + doorPower * 9) * (day ? 0.2 : 1);

        screens.forEach((screen, index) => {
            const bright = index === hovered ? 1 : day ? 0.95 : 0.86;
            const aim = !screen.ready
                ? 0
                : !reading || index === near || index === entering
                  ? bright
                  : day
                    ? 0.15
                    : 0.05;
            screen.power = ease(screen.power, aim, 4);
            lit(screen.picture, screen.power);
            lit(screen.mirror, screen.power);
            const cast = day ? text : screen.tint;
            shineOn(screen.around, cast, screen.power * 0.3);
            shineOn(screen.under, cast, screen.power * 0.34);
        });
        paint();

        return busy;
    };

    // Draws only while something moves.
    let handle = 0;
    let running = false;
    let last = 0;
    const tick = (now: number) => {
        const delta = Math.min((now - last) / 1000, 0.05);
        last = now;
        handle = frame(delta) ? requestAnimationFrame(tick) : 0;
    };
    wake = () => {
        if (running && !handle) {
            last = performance.now();
            handle = requestAnimationFrame(tick);
        }
    };

    let wanted = 0;
    let leaving = false;
    const stop = new AbortController();
    const detail = Math.min(
        1440,
        Math.round(innerWidth * Math.min(devicePixelRatio, 2) * 0.95),
    );

    if (options.portrait) {
        fetchPicture(options.portrait, 1024, stop.signal).then(
            (texture) => {
                if (stop.signal.aborted) {
                    texture.dispose();

                    return;
                }

                // Fills the frame like object-fit: cover, keeping the top of a tall photo.
                const { width: w, height: h } = texture.image as ImageBitmap;
                const fit =
                    (portraitFace.scale.x / portraitFace.scale.y) * (h / w);
                // A little closer, which leaves out the dark strip along the photo's top edge.
                const close = 0.955;
                texture.repeat.set(
                    Math.min(fit, 1) * close,
                    Math.min(1 / fit, 1) * close,
                );
                texture.offset.set(
                    (1 - texture.repeat.x) / 2,
                    close - texture.repeat.y,
                );
                texture.anisotropy = 8;
                portrait.map = keep(texture);
                portrait.needsUpdate = true;
                portraitFace.visible = true;
                wake();
            },
            // Without the photo the door is simply lit.
            () => {},
        );
    }

    // Near screens first; each one switches on when its picture is there.
    void (async () => {
        await document.fonts.ready;

        for (const [index, { src, name }] of options.pictures.entries()) {
            const texture = await (
                src
                    ? fetchPicture(src, detail, stop.signal)
                    : Promise.reject(new Error('No picture'))
            ).catch(() =>
                stop.signal.aborted
                    ? null
                    : day
                      ? nameplate(name, colors.door, colors.room)
                      : nameplate(
                            name,
                            `#${shaded(0.02).getHexString()}`,
                            colors.door,
                        ),
            );

            if (!texture || stop.signal.aborted) {
                texture?.dispose();

                return;
            }

            texture.anisotropy = 8;
            keep(texture);
            const screen = screens[index];
            const upsideDown = !texture.flipY;
            const blur = keep(
                drawn(36, 25, (pen) => {
                    pen.drawImage(
                        texture.image as CanvasImageSource,
                        0,
                        0,
                        36,
                        25,
                    );
                    const [r, g, b] = average(pen);
                    screen.tint.setRGB(r, g, b, THREE.SRGBColorSpace);
                    // The floor mirrors the lower edge best.
                    const fade = pen.createLinearGradient(
                        0,
                        upsideDown ? 0 : 25,
                        0,
                        upsideDown ? 25 : 0,
                    );
                    fade.addColorStop(0, 'transparent');
                    fade.addColorStop(1, `#${ground.getHexString()}`);
                    pen.fillStyle = fade;
                    pen.fillRect(0, 0, 36, 25);
                }),
            );
            blur.flipY = texture.flipY;
            screen.picture.map = texture;
            screen.picture.needsUpdate = true;
            screen.mirror.map = blur;
            screen.mirror.needsUpdate = true;
            screen.ready = true;
            wake();
        }
    })();

    const ray = new THREE.Raycaster();
    const spot = new THREE.Vector2();
    const faces = [...screens.map((screen) => screen.face), door];
    const hit = (event: MouseEvent) => {
        const area = canvas.getBoundingClientRect();
        spot.set(
            ((event.clientX - area.left) / area.width) * 2 - 1,
            1 - ((event.clientY - area.top) / area.height) * 2,
        );
        ray.setFromCamera(spot, camera);

        return faces.findIndex(
            (face) => face === ray.intersectObjects(faces)[0]?.object,
        );
    };
    const move = (event: PointerEvent) => {
        if (event.pointerType !== 'mouse') {
            return;
        }

        if (options.pointer) {
            pointer.set(
                (event.clientX / innerWidth) * 2 - 1,
                (event.clientY / innerHeight) * 2 - 1,
            );
        }

        if (options.onEnter) {
            const index = hit(event);
            hovered = index < 0 ? null : index;
            canvas.style.cursor = index < 0 ? '' : 'pointer';
        }

        wake();
    };
    const leave = () => {
        hovered = null;
        pointer.set(0, 0);
        wake();
    };
    let timer = 0;
    const pick = (event: MouseEvent) => {
        const index = hit(event);

        if (index === screens.length) {
            options.onDoor?.();
        } else if (index >= 0 && options.onEnter && !leaving) {
            const { onEnter } = options;

            if (still) {
                onEnter(index);

                return;
            }

            entering = index;
            leaving = true;
            wake();
            timer = window.setTimeout(() => {
                onEnter(index);
                // If the page never opens, step back again.
                timer = window.setTimeout(() => {
                    leaving = false;
                    wake();
                }, 4000);
            }, 520);
        }
    };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('click', pick);

    return {
        resize() {
            width = canvas.clientWidth || 1;
            height = canvas.clientHeight || 1;
            renderer.setSize(width, height, false);
            camera.aspect = width / height;
            camera.fov = stacked() ? 46 : 32;
            // Drawn at once: a resized canvas is empty until the next frame.
            paint();
            wake();
        },
        /** `place` counts along the stops; 1.5 is halfway from the second to the third. */
        walk(names: Stop[], place: number) {
            stops = names;
            wanted = Math.min(Math.max(place, 0), names.length - 1);
            position = Math.min(position, names.length - 1);
            wake();
        },
        setStill(value: boolean) {
            still = value;
            wake();
        },
        run(active: boolean) {
            running = active;

            if (active) {
                wake();
            } else {
                cancelAnimationFrame(handle);
                handle = 0;
            }
        },
        dispose() {
            running = false;
            cancelAnimationFrame(handle);
            clearTimeout(timer);
            stop.abort();
            canvas.removeEventListener('pointermove', move);
            canvas.removeEventListener('pointerleave', leave);
            canvas.removeEventListener('click', pick);
            trash.reverse().forEach((item) => item.dispose());
        },
    };
}

function average(pen: CanvasRenderingContext2D) {
    const { width, height } = pen.canvas;
    const { data } = pen.getImageData(0, 0, width, height);
    const sum = [0, 0, 0];
    data.forEach((value, index) => {
        if (index % 4 < 3) {
            sum[index % 4] += value;
        }
    });

    return sum.map((value) => value / (width * height * 255));
}

export type Hall = ReturnType<typeof createHall>;
