import { useEffect, useRef } from 'react';
import {
    ACESFilmicToneMapping,
    AmbientLight,
    BoxGeometry,
    BufferAttribute,
    BufferGeometry,
    Color,
    DirectionalLight,
    Euler,
    Group,
    IcosahedronGeometry,
    MathUtils,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    PerspectiveCamera,
    PointLight,
    Points,
    PointsMaterial,
    Scene,
    SRGBColorSpace,
    TorusGeometry,
    Vector3,
    WebGLRenderer,
} from 'three';

type ThreeDeconstructionProps = {
    accent: string;
    /** The page's text colours, for the parts without the accent. */
    foreground: string;
    muted: string;
    className?: string;
    isDark: boolean;
    scale?: number;
    cycles?: number;
    pointerEnabled?: boolean;
};

type ScenePart = {
    mesh: Mesh;
    origin: Vector3;
    destination: Vector3;
    originRotation: Euler;
    destinationRotation: Euler;
    drift: number;
    monogramPosition: Vector3;
    monogramRotation: Euler;
    monogramScale: Vector3;
};

const clamp = (value: number, minimum = 0, maximum = 1): number =>
    Math.min(maximum, Math.max(minimum, value));

const easeInOutCubic = (value: number): number =>
    value < 0.5
        ? 4 * value * value * value
        : 1 - Math.pow(-2 * value + 2, 3) / 2;

/**
 * A procedural Three.js sculpture whose parts transform across the whole page.
 * Everything is generated in code so the scene remains responsive and lightweight.
 */
export function ThreeDeconstruction({
    accent,
    foreground,
    muted,
    className = '',
    isDark,
    scale = 1,
    cycles = 3,
    pointerEnabled = true,
}: ThreeDeconstructionProps) {
    const hostRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const host = hostRef.current;

        if (!host) {
            return;
        }

        const reducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        );
        const scene = new Scene();
        const camera = new PerspectiveCamera(38, 1, 0.1, 100);
        let renderer: WebGLRenderer;

        try {
            renderer = new WebGLRenderer({
                alpha: true,
                antialias: window.innerWidth >= 768,
                powerPreference:
                    window.innerWidth < 768 ? 'low-power' : 'high-performance',
            });
        } catch {
            host.style.background = `radial-gradient(ellipse at 75% 35%, ${accent}22, transparent 60%)`;

            return;
        }

        host.style.background = '';

        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = SRGBColorSpace;
        renderer.toneMapping = ACESFilmicToneMapping;
        renderer.toneMappingExposure = isDark ? 1.1 : 0.92;
        host.appendChild(renderer.domElement);

        const sculpture = new Group();
        sculpture.rotation.z = -0.12;
        scene.add(sculpture);

        const accentColor = new Color(accent);
        const neutralColor = new Color(foreground);
        const mutedColor = new Color(muted);
        const partMaterial = new MeshStandardMaterial({
            color: neutralColor,
            roughness: 0.42,
            metalness: 0.58,
            transparent: true,
            opacity: isDark ? 0.62 : 0.34,
        });
        const accentMaterial = new MeshStandardMaterial({
            color: accentColor,
            emissive: accentColor,
            emissiveIntensity: isDark ? 0.24 : 0.08,
            roughness: 0.35,
            metalness: 0.4,
            transparent: true,
            opacity: 0.82,
        });
        const lineMaterial = new MeshBasicMaterial({
            color: accentColor,
            wireframe: true,
            transparent: true,
            opacity: isDark ? 0.28 : 0.18,
        });

        const parts: ScenePart[] = [];
        const partCount = window.innerWidth < 640 ? 7 : 12;
        // Seven strokes form MA. Desktop splits the longer strokes into tiles.
        const strokes = [
            [-1.65, -0.85, -1.65, 0.85],
            [-1.65, 0.85, -0.95, -0.1],
            [-0.95, -0.1, -0.25, 0.85],
            [-0.25, 0.85, -0.25, -0.85],
            [0.25, -0.85, 0.95, 0.85],
            [0.95, 0.85, 1.65, -0.85],
            [0.54, -0.16, 1.36, -0.16],
        ];
        const tiles = strokes.flatMap(([x1, y1, x2, y2], index) => {
            const count = partCount === 12 && index < 5 ? 2 : 1;

            return Array.from({ length: count }, (_, tile) => {
                const middle = (tile + 0.5) / count;

                return {
                    position: new Vector3(
                        MathUtils.lerp(x1, x2, middle),
                        MathUtils.lerp(y1, y2, middle),
                        0,
                    ),
                    rotation: new Euler(0, 0, Math.atan2(y2 - y1, x2 - x1)),
                    length: Math.hypot(x2 - x1, y2 - y1) / count - 0.025,
                };
            });
        });
        let assembly = 0;
        const heroInfluence = 1;
        const pointer = { x: 0, y: 0 };

        for (let index = 0; index < partCount; index += 1) {
            const angle = (index / partCount) * Math.PI * 2;
            const radius = index % 3 === 0 ? 1.7 : 2.15;
            const height = 0.18 + (index % 4) * 0.08;
            const width = 0.78 + (index % 3) * 0.24;
            const depth = 0.06 + (index % 2) * 0.05;
            const geometry = new BoxGeometry(width, height, depth);
            const mesh = new Mesh(
                geometry,
                index % 5 === 0 ? accentMaterial : partMaterial,
            );
            const origin = new Vector3(
                Math.cos(angle) * radius,
                Math.sin(angle) * radius * 0.74,
                -0.7 + (index % 4) * 0.34,
            );
            const radialForce = 1.2 + (index % 4) * 0.38;
            const destination = origin
                .clone()
                .add(
                    new Vector3(
                        Math.cos(angle) * radialForce,
                        Math.sin(angle) * radialForce +
                            (index % 2 === 0 ? 0.5 : -0.45),
                        ((index % 3) - 1) * 1.15,
                    ),
                );
            const originRotation = new Euler(
                angle * 0.08,
                angle * 0.18,
                angle + Math.PI / 2,
            );
            const destinationRotation = new Euler(
                originRotation.x + (index % 2 === 0 ? 1.1 : -0.85),
                originRotation.y + 0.65 + index * 0.07,
                originRotation.z + (index % 2 === 0 ? 0.9 : -1.2),
            );

            mesh.position.copy(origin);
            mesh.rotation.copy(originRotation);
            sculpture.add(mesh);
            parts.push({
                mesh,
                origin,
                destination,
                originRotation,
                destinationRotation,
                drift: 0.25 + index * 0.045,
                monogramPosition: tiles[index].position,
                monogramRotation: tiles[index].rotation,
                monogramScale: new Vector3(
                    tiles[index].length / width,
                    0.13 / height,
                    1,
                ),
            });
        }

        const core = new Mesh(new IcosahedronGeometry(1.05, 1), lineMaterial);
        core.scale.set(0.85, 1.25, 0.85);
        sculpture.add(core);

        const orbitMaterial = new MeshBasicMaterial({
            color: mutedColor,
            wireframe: true,
            transparent: true,
            opacity: isDark ? 0.2 : 0.14,
        });
        const orbit = new Mesh(
            new TorusGeometry(2.8, 0.012, 4, 160),
            orbitMaterial,
        );
        orbit.rotation.x = Math.PI * 0.57;
        orbit.rotation.y = 0.4;
        sculpture.add(orbit);

        const pointCount = window.innerWidth < 640 ? 70 : 150;
        const pointPositions = new Float32Array(pointCount * 3);
        const pointOrigins = new Float32Array(pointCount * 3);

        for (let index = 0; index < pointCount; index += 1) {
            const stride = index * 3;
            const angle = index * 2.399963;
            const radius = 2.6 + ((index * 17) % 31) * 0.105;

            pointOrigins[stride] = Math.cos(angle) * radius;
            pointOrigins[stride + 1] =
                Math.sin(angle) * radius * 0.62 +
                (((index * 13) % 19) / 19 - 0.5);
            pointOrigins[stride + 2] = ((index * 29) % 41) / 8 - 2.5;
            pointPositions[stride] = pointOrigins[stride];
            pointPositions[stride + 1] = pointOrigins[stride + 1];
            pointPositions[stride + 2] = pointOrigins[stride + 2];
        }

        const pointGeometry = new BufferGeometry();
        pointGeometry.setAttribute(
            'position',
            new BufferAttribute(pointPositions, 3),
        );
        const pointMaterial = new PointsMaterial({
            color: accentColor,
            size: window.innerWidth < 640 ? 0.025 : 0.032,
            sizeAttenuation: true,
            transparent: true,
            opacity: isDark ? 0.58 : 0.38,
        });
        const points = new Points(pointGeometry, pointMaterial);
        scene.add(points);

        scene.add(new AmbientLight(0xffffff, isDark ? 0.9 : 1.35));
        const keyLight = new DirectionalLight(0xffffff, isDark ? 3.2 : 2.4);
        keyLight.position.set(-3, 5, 6);
        scene.add(keyLight);
        const accentLight = new PointLight(accentColor, 7, 14, 2);
        accentLight.position.set(3.5, -1, 3);
        scene.add(accentLight);

        let targetProgress = 0;
        let currentProgress = 0;
        let frameId = 0;
        let visible = true;
        let pageVisible = !document.hidden;
        let elapsed = 0;
        let previousTime = performance.now();

        const updateScrollProgress = () => {
            const travel = Math.max(
                document.documentElement.scrollHeight - window.innerHeight,
                1,
            );
            targetProgress = clamp(window.scrollY / travel);
            assembly = reducedMotion.matches
                ? 1
                : easeInOutCubic(
                      (1 - Math.cos(targetProgress * Math.PI * 2 * cycles)) / 2,
                  );
        };

        const resize = () => {
            const { width, height } = host.getBoundingClientRect();

            if (width === 0 || height === 0) {
                return;
            }

            renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
            renderer.setSize(width, height, false);
            camera.aspect = width / height;
            camera.position.set(width < 720 ? 0 : 0.65, 0.05, 8.5);
            camera.updateProjectionMatrix();
            updateScrollProgress();
        };

        const onPointerMove = (event: PointerEvent) => {
            if (
                !pointerEnabled ||
                event.pointerType !== 'mouse' ||
                reducedMotion.matches
            ) {
                return;
            }

            pointer.x = (event.clientX / window.innerWidth - 0.5) * 0.12;
            pointer.y = (event.clientY / window.innerHeight - 0.5) * 0.08;
        };
        const resetPointer = () => {
            pointer.x = 0;
            pointer.y = 0;
        };
        let displayedAssembly = assembly;
        let tiltX = 0;
        let tiltY = 0;
        const unitScale = new Vector3(1, 1, 1);
        const heroPosition = new Vector3();

        const renderFrame = (time: number) => {
            // Nobody sees this while the works hall covers the page.
            if (document.documentElement.hasAttribute('data-hall-covers')) {
                frameId = window.requestAnimationFrame(renderFrame);

                return;
            }

            const delta = Math.min((time - previousTime) / 1000, 0.05);
            previousTime = time;
            elapsed += delta;
            currentProgress +=
                (targetProgress - currentProgress) *
                (reducedMotion.matches ? 1 : 0.075);

            const deconstruction = Math.sin(currentProgress * Math.PI);
            const progress = easeInOutCubic(deconstruction);
            const idle = reducedMotion.matches
                ? 0
                : elapsed * (1 - heroInfluence) + assembly * 2;
            const damping = reducedMotion.matches
                ? 1
                : 1 - Math.exp(-delta * 12);
            displayedAssembly = MathUtils.lerp(
                displayedAssembly,
                assembly,
                damping,
            );
            tiltX = MathUtils.lerp(tiltX, pointer.x, damping);
            tiltY = MathUtils.lerp(tiltY, pointer.y, damping);
            host.dataset.maAssembly = displayedAssembly.toFixed(3);
            host.dataset.maInfluence = heroInfluence.toFixed(3);

            parts.forEach((part, index) => {
                part.mesh.position.lerpVectors(
                    part.origin,
                    part.destination,
                    progress,
                );
                part.mesh.position.y +=
                    Math.sin(idle * 0.45 + index) *
                    part.drift *
                    (1 - progress * 0.55);
                part.mesh.rotation.set(
                    MathUtils.lerp(
                        part.originRotation.x,
                        part.destinationRotation.x,
                        progress,
                    ),
                    MathUtils.lerp(
                        part.originRotation.y,
                        part.destinationRotation.y,
                        progress,
                    ),
                    MathUtils.lerp(
                        part.originRotation.z,
                        part.destinationRotation.z,
                        progress,
                    ),
                );
                heroPosition.lerpVectors(
                    part.origin,
                    part.monogramPosition,
                    displayedAssembly,
                );
                part.mesh.position.lerp(heroPosition, heroInfluence);
                part.mesh.rotation.set(
                    MathUtils.lerp(
                        part.mesh.rotation.x,
                        MathUtils.lerp(
                            part.originRotation.x,
                            part.monogramRotation.x,
                            displayedAssembly,
                        ),
                        heroInfluence,
                    ),
                    MathUtils.lerp(
                        part.mesh.rotation.y,
                        MathUtils.lerp(
                            part.originRotation.y,
                            part.monogramRotation.y,
                            displayedAssembly,
                        ),
                        heroInfluence,
                    ),
                    MathUtils.lerp(
                        part.mesh.rotation.z,
                        MathUtils.lerp(
                            part.originRotation.z,
                            part.monogramRotation.z,
                            displayedAssembly,
                        ),
                        heroInfluence,
                    ),
                );
                part.mesh.scale.lerpVectors(
                    unitScale,
                    part.monogramScale,
                    displayedAssembly * heroInfluence,
                );
            });

            core.rotation.x = idle * 0.08 + progress * 1.25;
            core.rotation.y = idle * 0.12 + progress * 1.8;
            core.scale.setScalar(1 - progress * 0.26);
            core.scale.y *= 1.35;
            orbit.rotation.z = idle * -0.035 + progress * 0.9;
            orbit.scale.setScalar(1 + progress * 0.18);
            sculpture.rotation.y =
                Math.sin(idle * 0.18) * 0.08 -
                progress * 0.32 +
                currentProgress * Math.PI * 0.55;
            sculpture.rotation.x =
                Math.sin(currentProgress * Math.PI * 2) * 0.18;
            sculpture.position.y =
                Math.sin(currentProgress * Math.PI * 2) * 0.42;
            sculpture.position.x =
                Math.sin(currentProgress * Math.PI * 3) * 0.28;
            // The backdrop never changes the project section's scroll or card transforms.
            sculpture.rotation.x = MathUtils.lerp(
                sculpture.rotation.x,
                tiltY,
                heroInfluence,
            );
            sculpture.rotation.y = MathUtils.lerp(
                sculpture.rotation.y,
                tiltX,
                heroInfluence,
            );
            sculpture.rotation.z = MathUtils.lerp(
                -0.12,
                0,
                displayedAssembly * heroInfluence,
            );
            sculpture.position.multiplyScalar(1 - heroInfluence);
            sculpture.scale.setScalar(
                MathUtils.lerp(
                    1,
                    Math.min(1, camera.aspect * 1.5),
                    heroInfluence,
                ) * scale,
            );
            lineMaterial.opacity =
                (isDark ? 0.28 : 0.18) *
                (1 - displayedAssembly * heroInfluence);
            orbitMaterial.opacity =
                (isDark ? 0.2 : 0.14) *
                (1 - displayedAssembly * heroInfluence * 0.85);

            const positionAttribute = pointGeometry.getAttribute(
                'position',
            ) as BufferAttribute;
            const positions = positionAttribute.array as Float32Array;

            for (let index = 0; index < pointCount; index += 1) {
                const stride = index * 3;
                const spread = 1 + progress * (0.24 + (index % 7) * 0.018);

                positions[stride] = pointOrigins[stride] * spread;
                positions[stride + 1] =
                    pointOrigins[stride + 1] * spread +
                    Math.sin(idle * 0.22 + index) * 0.025;
                positions[stride + 2] =
                    pointOrigins[stride + 2] +
                    progress * ((index % 5) - 2) * 0.12;
            }

            positionAttribute.needsUpdate = true;
            points.rotation.z =
                idle * 0.012 -
                progress * 0.08 +
                currentProgress * Math.PI * 0.16;
            renderer.render(scene, camera);

            if (visible && pageVisible && !reducedMotion.matches) {
                frameId = window.requestAnimationFrame(renderFrame);
            }
        };

        const startRendering = () => {
            window.cancelAnimationFrame(frameId);
            previousTime = performance.now();
            frameId = window.requestAnimationFrame(renderFrame);
        };

        const handleVisibility = () => {
            pageVisible = !document.hidden;

            if (pageVisible && visible) {
                startRendering();
            } else {
                window.cancelAnimationFrame(frameId);
            }
        };

        const handleMotionPreference = () => {
            updateScrollProgress();
            startRendering();
        };

        const visibilityObserver = new IntersectionObserver(
            ([entry]) => {
                visible = entry.isIntersecting;

                if (visible && pageVisible) {
                    startRendering();
                } else {
                    window.cancelAnimationFrame(frameId);
                }
            },
            { rootMargin: '120px' },
        );
        const resizeObserver = new ResizeObserver(resize);

        visibilityObserver.observe(host);
        resizeObserver.observe(host);
        window.addEventListener('scroll', updateScrollProgress, {
            passive: true,
        });
        window.addEventListener('pointermove', onPointerMove, {
            passive: true,
        });
        window.addEventListener('blur', resetPointer);
        document.addEventListener('visibilitychange', handleVisibility);
        reducedMotion.addEventListener('change', handleMotionPreference);
        resize();
        updateScrollProgress();
        startRendering();

        return () => {
            window.cancelAnimationFrame(frameId);
            visibilityObserver.disconnect();
            resizeObserver.disconnect();
            window.removeEventListener('scroll', updateScrollProgress);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('blur', resetPointer);
            document.removeEventListener('visibilitychange', handleVisibility);
            reducedMotion.removeEventListener('change', handleMotionPreference);

            scene.traverse((object) => {
                if (!(object instanceof Mesh)) {
                    return;
                }

                object.geometry.dispose();
            });
            partMaterial.dispose();
            accentMaterial.dispose();
            lineMaterial.dispose();
            orbitMaterial.dispose();
            pointGeometry.dispose();
            pointMaterial.dispose();
            renderer.dispose();
            renderer.forceContextLoss();
            renderer.domElement.remove();
        };
    }, [accent, foreground, muted, isDark, scale, cycles, pointerEnabled]);

    return (
        <div
            ref={hostRef}
            aria-hidden="true"
            className={`portfolio-three-stage ${className}`}
        />
    );
}
