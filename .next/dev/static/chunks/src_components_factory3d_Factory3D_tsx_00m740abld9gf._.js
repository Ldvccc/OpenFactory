(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,"[project]/src/components/factory3d/Factory3D.tsx [app-client] (ecmascript)",((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>Factory3D,
    "stationX",
    ()=>stationX
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
// Vue 3D de l'intérieur de l'usine (Palier 1) : géométrie simple uniquement (boîtes, cylindres),
// aucun modèle ni texture téléchargés. Étiquettes en DOM superposé (projetées à chaque image) :
// aucune police distante, et pas de racine React secondaire comme avec drei <Html>.
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$react$2d$three$2d$fiber$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/node_modules/@react-three/fiber/dist/react-three-fiber.esm.js [app-client] (ecmascript) <locals>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$events$2d$e51d7528$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__F__as__useFrame$3e$__ = __turbopack_context__.i("[project]/node_modules/@react-three/fiber/dist/events-e51d7528.esm.js [app-client] (ecmascript) <export F as useFrame>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$events$2d$e51d7528$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__D__as__useThree$3e$__ = __turbopack_context__.i("[project]/node_modules/@react-three/fiber/dist/events-e51d7528.esm.js [app-client] (ecmascript) <export D as useThree>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$drei$2f$core$2f$OrbitControls$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/@react-three/drei/core/OrbitControls.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$three$2f$build$2f$three$2e$core$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/three/build/three.core.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$stations$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/stations.ts [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$status$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/status.ts [app-client] (ecmascript)");
;
var _s = __turbopack_context__.k.signature(), _s1 = __turbopack_context__.k.signature(), _s2 = __turbopack_context__.k.signature(), _s3 = __turbopack_context__.k.signature();
"use client";
;
;
;
;
;
;
const SPACING = 7;
const LINE_HALF_WIDTH = (__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$stations$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["STATIONS"].length - 1) * SPACING / 2 + 3.5; // demi-largeur à cadrer en vue d'ensemble
const NEUTRAL = "#cbd5e1";
const DARK = "#64748b";
const SELECT = "#2563eb";
const LABEL_HEIGHT = 5.2;
function stationX(index) {
    return (index - (__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$stations$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["STATIONS"].length - 1) / 2) * SPACING;
}
function Factory3D({ state, selectedId, onSelect, resetKey, onContextLost }) {
    _s();
    const labelRefs = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])([]);
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
        className: "relative h-full w-full",
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$react$2d$three$2d$fiber$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$locals$3e$__["Canvas"], {
                camera: {
                    position: [
                        0,
                        18,
                        28
                    ],
                    fov: 40,
                    near: 0.5,
                    far: 300
                },
                dpr: [
                    1,
                    1.75
                ],
                onCreated: ({ gl })=>{
                    gl.domElement.addEventListener("webglcontextlost", (e)=>{
                        e.preventDefault();
                        onContextLost();
                    });
                },
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("color", {
                        attach: "background",
                        args: [
                            "#eef2f7"
                        ]
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 49,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("hemisphereLight", {
                        args: [
                            "#ffffff",
                            "#cbd5e1",
                            1.1
                        ]
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 50,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("directionalLight", {
                        position: [
                            12,
                            20,
                            10
                        ],
                        intensity: 1.4
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 51,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("directionalLight", {
                        position: [
                            -14,
                            10,
                            -8
                        ],
                        intensity: 0.4
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 52,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(Floor, {}, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 54,
                        columnNumber: 9
                    }, this),
                    __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$stations$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["STATIONS"].map((s, i)=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(Station, {
                            def: s,
                            x: stationX(i),
                            visual: (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$status$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["stationVisual"])(s.id, state),
                            state: state,
                            selected: selectedId === s.id,
                            onSelect: onSelect
                        }, s.id, false, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 57,
                            columnNumber: 11
                        }, this)),
                    __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$stations$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["STATIONS"].slice(0, -1).map((s, i)=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(Conveyor, {
                            fromX: stationX(i) + 2.3,
                            toX: stationX(i + 1) - 2.3
                        }, s.id, false, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 69,
                            columnNumber: 11
                        }, this)),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$drei$2f$core$2f$OrbitControls$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["OrbitControls"], {
                        makeDefault: true,
                        enableDamping: true,
                        dampingFactor: 0.1,
                        minDistance: 6,
                        maxDistance: 70,
                        maxPolarAngle: Math.PI / 2.15
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 72,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(CameraRig, {
                        selectedId: selectedId,
                        resetKey: resetKey
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 80,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(LabelProjector, {
                        labelRefs: labelRefs
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 81,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 39,
                columnNumber: 7
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "pointer-events-none absolute inset-0 overflow-hidden",
                children: __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$stations$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["STATIONS"].map((s, i)=>{
                    const visual = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$status$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["stationVisual"])(s.id, state);
                    const color = __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$status$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["VISUAL_COLOR"][visual.status];
                    const selected = selectedId === s.id;
                    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                        ref: (el)=>{
                            labelRefs.current[i] = el;
                        },
                        type: "button",
                        onClick: ()=>onSelect(s.id),
                        style: {
                            visibility: "hidden"
                        },
                        className: `pointer-events-auto absolute left-0 top-0 whitespace-nowrap rounded-md border bg-white/95 px-2 py-1 text-left shadow-sm ${selected ? "z-10 border-blue-600 ring-2 ring-blue-300" : "border-slate-200 hover:border-slate-400"}`,
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "flex items-center gap-1.5 text-[11px] font-semibold text-slate-900",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                        className: "h-2 w-2 rounded-full",
                                        style: {
                                            backgroundColor: color
                                        }
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                        lineNumber: 103,
                                        columnNumber: 17
                                    }, this),
                                    s.order,
                                    ". ",
                                    s.name,
                                    s.isBottleneck && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                        className: "text-[9px] font-bold text-amber-700",
                                        children: "GOULOT"
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                        lineNumber: 105,
                                        columnNumber: 36
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 102,
                                columnNumber: 15
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "text-[10px] text-slate-500",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                        style: {
                                            color
                                        },
                                        className: "font-semibold",
                                        children: visual.label
                                    }, void 0, false, {
                                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                        lineNumber: 108,
                                        columnNumber: 17
                                    }, this),
                                    " ",
                                    "· ",
                                    s.capacityVph,
                                    " véh/h nominal"
                                ]
                            }, void 0, true, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 107,
                                columnNumber: 15
                            }, this)
                        ]
                    }, s.id, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 90,
                        columnNumber: 13
                    }, this);
                })
            }, void 0, false, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 84,
                columnNumber: 7
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
        lineNumber: 38,
        columnNumber: 5
    }, this);
}
_s(Factory3D, "ubMVNHPmMTu5wONzXkemADIzqGk=");
_c = Factory3D;
/** Place chaque étiquette DOM au-dessus de son poste en projetant le point 3D à l'écran. */ function LabelProjector({ labelRefs }) {
    _s1();
    const v = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(new __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$three$2f$build$2f$three$2e$core$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Vector3"]());
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$events$2d$e51d7528$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__F__as__useFrame$3e$__["useFrame"])({
        "LabelProjector.useFrame": ({ camera, size })=>{
            __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$stations$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["STATIONS"].forEach({
                "LabelProjector.useFrame": (_, i)=>{
                    const el = labelRefs.current[i];
                    if (!el) return;
                    v.current.set(stationX(i), LABEL_HEIGHT, 0).project(camera);
                    const behind = v.current.z > 1;
                    el.style.visibility = behind ? "hidden" : "visible";
                    if (behind) return;
                    const px = (v.current.x + 1) / 2 * size.width;
                    const py = (1 - v.current.y) / 2 * size.height;
                    el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
                }
            }["LabelProjector.useFrame"]);
        }
    }["LabelProjector.useFrame"]);
    return null;
}
_s1(LabelProjector, "rGuO/Y4LdsL3Pr1jEQUKv3fs3Fk=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$events$2d$e51d7528$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__F__as__useFrame$3e$__["useFrame"]
    ];
});
_c1 = LabelProjector;
function CameraRig({ selectedId, resetKey }) {
    _s2();
    const camera = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$events$2d$e51d7528$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__D__as__useThree$3e$__["useThree"])({
        "CameraRig.useThree[camera]": (s)=>s.camera
    }["CameraRig.useThree[camera]"]);
    const controls = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$events$2d$e51d7528$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__D__as__useThree$3e$__["useThree"])({
        "CameraRig.useThree[controls]": (s)=>s.controls
    }["CameraRig.useThree[controls]"]);
    const aspect = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$events$2d$e51d7528$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__D__as__useThree$3e$__["useThree"])({
        "CameraRig.useThree[aspect]": (s)=>s.size.width / Math.max(1, s.size.height)
    }["CameraRig.useThree[aspect]"]);
    const anim = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "CameraRig.useEffect": ()=>{
            if (!controls) return;
            const idx = __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$stations$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["STATIONS"].findIndex({
                "CameraRig.useEffect.idx": (s)=>s.id === selectedId
            }["CameraRig.useEffect.idx"]);
            let toPos;
            let toTarget;
            if (idx >= 0) {
                // Visée décalée vers la droite : le poste reste visible à gauche du panneau latéral.
                const x = stationX(idx) + 2.4;
                toTarget = new __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$three$2f$build$2f$three$2e$core$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Vector3"](x, 1.4, 0);
                toPos = new __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$three$2f$build$2f$three$2e$core$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Vector3"](x + 3, 7, 11.5);
            } else {
                // Distance qui fait tenir toute la ligne dans la largeur du cadre, quel que soit le ratio.
                const halfFov = __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$three$2f$build$2f$three$2e$core$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["MathUtils"].degToRad(camera.fov / 2);
                const dist = Math.max(LINE_HALF_WIDTH / (Math.tan(halfFov) * aspect), 18) * 1.18;
                toTarget = new __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$three$2f$build$2f$three$2e$core$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Vector3"](0, 0.5, 0);
                toPos = new __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$three$2f$build$2f$three$2e$core$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Vector3"](0, dist * 0.55, dist * 0.84);
            }
            anim.current = {
                fromPos: camera.position.clone(),
                toPos,
                fromTarget: controls.target.clone(),
                toTarget,
                t: 0
            };
        }
    }["CameraRig.useEffect"], [
        selectedId,
        resetKey,
        aspect,
        camera,
        controls
    ]);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$events$2d$e51d7528$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__F__as__useFrame$3e$__["useFrame"])({
        "CameraRig.useFrame": (_, dt)=>{
            const a = anim.current;
            if (!a || !controls) return;
            a.t = Math.min(1, a.t + dt / 0.9);
            const k = 1 - Math.pow(1 - a.t, 3); // ease-out
            camera.position.lerpVectors(a.fromPos, a.toPos, k);
            controls.target.lerpVectors(a.fromTarget, a.toTarget, k);
            controls.update();
            if (a.t >= 1) anim.current = null;
        }
    }["CameraRig.useFrame"]);
    return null;
}
_s2(CameraRig, "7RGh52zcbIoALDchR9xQ5pGeFl8=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$events$2d$e51d7528$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__D__as__useThree$3e$__["useThree"],
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$events$2d$e51d7528$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__D__as__useThree$3e$__["useThree"],
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$events$2d$e51d7528$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__D__as__useThree$3e$__["useThree"],
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$react$2d$three$2f$fiber$2f$dist$2f$events$2d$e51d7528$2e$esm$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__F__as__useFrame$3e$__["useFrame"]
    ];
});
_c2 = CameraRig;
// ------------------------------------------------------------------- décor
function Floor() {
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("group", {
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                "rotation-x": -Math.PI / 2,
                "position-y": -0.01,
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("planeGeometry", {
                        args: [
                            80,
                            34
                        ]
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 196,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
                        color: "#f8fafc"
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 197,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 195,
                columnNumber: 7
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("gridHelper", {
                args: [
                    80,
                    40,
                    "#cbd5e1",
                    "#e2e8f0"
                ],
                "position-y": 0
            }, void 0, false, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 199,
                columnNumber: 7
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                "rotation-x": -Math.PI / 2,
                position: [
                    0,
                    0.005,
                    4.2
                ],
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("planeGeometry", {
                        args: [
                            (__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$stations$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["STATIONS"].length - 1) * SPACING + 8,
                            0.12
                        ]
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 202,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshBasicMaterial", {
                        color: "#facc15"
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 203,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 201,
                columnNumber: 7
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
        lineNumber: 194,
        columnNumber: 5
    }, this);
}
_c3 = Floor;
function Conveyor({ fromX, toX }) {
    const len = toX - fromX;
    const mid = (fromX + toX) / 2;
    const rollers = Math.max(2, Math.floor(len / 0.5));
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("group", {
        position: [
            mid,
            0,
            0
        ],
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                "position-y": 0.45,
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                        args: [
                            len,
                            0.12,
                            1.1
                        ]
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 216,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
                        color: "#475569"
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 217,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 215,
                columnNumber: 7
            }, this),
            Array.from({
                length: rollers
            }, (_, i)=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                    position: [
                        -len / 2 + (i + 0.5) * (len / rollers),
                        0.53,
                        0
                    ],
                    "rotation-x": Math.PI / 2,
                    children: [
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("cylinderGeometry", {
                            args: [
                                0.06,
                                0.06,
                                1.0,
                                8
                            ]
                        }, void 0, false, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 221,
                            columnNumber: 11
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
                            color: "#94a3b8"
                        }, void 0, false, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 222,
                            columnNumber: 11
                        }, this)
                    ]
                }, i, true, {
                    fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                    lineNumber: 220,
                    columnNumber: 9
                }, this)),
            [
                -len / 2 + 0.2,
                len / 2 - 0.2
            ].map((px)=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                    position: [
                        px,
                        0.2,
                        0
                    ],
                    children: [
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                            args: [
                                0.12,
                                0.4,
                                0.9
                            ]
                        }, void 0, false, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 228,
                            columnNumber: 11
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
                            color: DARK
                        }, void 0, false, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 229,
                            columnNumber: 11
                        }, this)
                    ]
                }, px, true, {
                    fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                    lineNumber: 227,
                    columnNumber: 9
                }, this)),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                position: [
                    len / 2 - 0.35,
                    0.6,
                    0
                ],
                rotation: [
                    -Math.PI / 2,
                    0,
                    -Math.PI / 2
                ],
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("coneGeometry", {
                        args: [
                            0.22,
                            0.4,
                            3
                        ]
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 234,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
                        color: "#e2e8f0"
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 235,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 233,
                columnNumber: 7
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
        lineNumber: 214,
        columnNumber: 5
    }, this);
}
_c4 = Conveyor;
function Station({ def, x, visual, state, selected, onSelect }) {
    _s3();
    const [hovered, setHovered] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const color = __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$status$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["VISUAL_COLOR"][visual.status];
    const live = state?.stations[def.id];
    const fill = live?.queue != null && def.bufferMax ? Math.min(1, live.queue / def.bufferMax) : null;
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "Station.useEffect": ()=>{
            if (!hovered) return;
            document.body.style.cursor = "pointer";
            return ({
                "Station.useEffect": ()=>{
                    document.body.style.cursor = "";
                }
            })["Station.useEffect"];
        }
    }["Station.useEffect"], [
        hovered
    ]);
    const handlers = {
        onClick: (e)=>{
            e.stopPropagation();
            onSelect(def.id);
        },
        onPointerOver: (e)=>{
            e.stopPropagation();
            setHovered(true);
        },
        onPointerOut: ()=>setHovered(false)
    };
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("group", {
        position: [
            x,
            0,
            0
        ],
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("group", {
                ...handlers,
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        "position-y": 0.06,
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                args: [
                                    4.8,
                                    0.12,
                                    4
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 283,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
                                color: selected ? "#dbeafe" : hovered ? "#f1f5f9" : "#e2e8f0"
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 284,
                                columnNumber: 11
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 282,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(StationBody, {
                        id: def.id,
                        color: color,
                        robots: state?.robots ?? null
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 286,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        "position-y": 4.35,
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("cylinderGeometry", {
                                args: [
                                    0.22,
                                    0.22,
                                    0.35,
                                    16
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 289,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
                                color: color,
                                emissive: color,
                                emissiveIntensity: 0.6
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 290,
                                columnNumber: 11
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 288,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        "position-y": 4.05,
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("cylinderGeometry", {
                                args: [
                                    0.05,
                                    0.05,
                                    0.3,
                                    8
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 293,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
                                color: DARK
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 294,
                                columnNumber: 11
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 292,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 280,
                columnNumber: 7
            }, this),
            selected && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                "rotation-x": -Math.PI / 2,
                "position-y": 0.14,
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("ringGeometry", {
                        args: [
                            2.9,
                            3.15,
                            48
                        ]
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 300,
                        columnNumber: 11
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshBasicMaterial", {
                        color: SELECT
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 301,
                        columnNumber: 11
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 299,
                columnNumber: 9
            }, this),
            def.bufferMax != null && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(BufferGauge, {
                fill: fill
            }, void 0, false, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 305,
                columnNumber: 33
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
        lineNumber: 279,
        columnNumber: 5
    }, this);
}
_s3(Station, "JKEOLS+xIAMlZWt01rsMedIeKAg=");
_c5 = Station;
/** Jauge verticale du tampon de sortie (file mesurée / capacité du référentiel). */ function BufferGauge({ fill }) {
    const h = 2;
    const f = fill ?? 0;
    const low = fill != null && fill < 0.2;
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("group", {
        position: [
            2.7,
            0,
            -1.6
        ],
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                "position-y": h / 2 + 0.12,
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                        args: [
                            0.34,
                            h,
                            0.34
                        ]
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 319,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
                        color: "#ffffff",
                        transparent: true,
                        opacity: 0.35
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 320,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 318,
                columnNumber: 7
            }, this),
            fill != null && f > 0 && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                "position-y": 0.12 + h * f / 2,
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                        args: [
                            0.3,
                            h * f,
                            0.3
                        ]
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 324,
                        columnNumber: 11
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
                        color: low ? "#dc2626" : "#3b82f6"
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 325,
                        columnNumber: 11
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 323,
                columnNumber: 9
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
        lineNumber: 317,
        columnNumber: 5
    }, this);
}
_c6 = BufferGauge;
/** Silhouette simple propre à chaque poste ; les volumes principaux portent la couleur d'état. */ function StationBody({ id, color, robots }) {
    const body = /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
        color: color,
        roughness: 0.55
    }, void 0, false, {
        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
        lineNumber: 334,
        columnNumber: 16
    }, this);
    const neutral = /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
        color: NEUTRAL,
        roughness: 0.7
    }, void 0, false, {
        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
        lineNumber: 335,
        columnNumber: 19
    }, this);
    const dark = /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
        color: DARK,
        roughness: 0.7
    }, void 0, false, {
        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
        lineNumber: 336,
        columnNumber: 16
    }, this);
    switch(id){
        case "stamp":
            return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("group", {
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        position: [
                            0,
                            0.55,
                            0
                        ],
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                args: [
                                    3,
                                    0.8,
                                    2
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 343,
                                columnNumber: 13
                            }, this),
                            neutral
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 342,
                        columnNumber: 11
                    }, this),
                    [
                        -1.3,
                        1.3
                    ].map((px)=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                            position: [
                                px,
                                1.9,
                                0
                            ],
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                    args: [
                                        0.6,
                                        3.2,
                                        0.8
                                    ]
                                }, void 0, false, {
                                    fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                    lineNumber: 348,
                                    columnNumber: 15
                                }, this),
                                dark
                            ]
                        }, px, true, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 347,
                            columnNumber: 13
                        }, this)),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        position: [
                            0,
                            3.55,
                            0
                        ],
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                args: [
                                    3.4,
                                    0.9,
                                    1.6
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 353,
                                columnNumber: 13
                            }, this),
                            body
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 352,
                        columnNumber: 11
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        position: [
                            0,
                            2.3,
                            0
                        ],
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                args: [
                                    2,
                                    0.6,
                                    1.3
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 357,
                                columnNumber: 13
                            }, this),
                            body
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 356,
                        columnNumber: 11
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 341,
                columnNumber: 9
            }, this);
        case "weld":
            {
                const names = robots ? Object.keys(robots) : [
                    "R1",
                    "R2"
                ];
                return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("group", {
                    children: [
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                            position: [
                                0,
                                0.6,
                                0
                            ],
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                    args: [
                                        3.2,
                                        0.9,
                                        1.6
                                    ]
                                }, void 0, false, {
                                    fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                    lineNumber: 368,
                                    columnNumber: 13
                                }, this),
                                body
                            ]
                        }, void 0, true, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 367,
                            columnNumber: 11
                        }, this),
                        names.slice(0, 2).map((r, i)=>{
                            const rs = robots?.[r];
                            const rColor = rs == null ? NEUTRAL : rs === "ok" ? __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$status$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["VISUAL_COLOR"].ok : __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$status$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["VISUAL_COLOR"].fault;
                            const z = i === 0 ? 1.45 : -1.45;
                            return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("group", {
                                position: [
                                    0,
                                    0.12,
                                    z
                                ],
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                                        "position-y": 0.25,
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("cylinderGeometry", {
                                                args: [
                                                    0.4,
                                                    0.45,
                                                    0.5,
                                                    16
                                                ]
                                            }, void 0, false, {
                                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                                lineNumber: 378,
                                                columnNumber: 19
                                            }, this),
                                            dark
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                        lineNumber: 377,
                                        columnNumber: 17
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                                        position: [
                                            0,
                                            1.2,
                                            0
                                        ],
                                        "rotation-x": i === 0 ? 0.35 : -0.35,
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                                args: [
                                                    0.3,
                                                    1.6,
                                                    0.3
                                                ]
                                            }, void 0, false, {
                                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                                lineNumber: 382,
                                                columnNumber: 19
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
                                                color: rColor
                                            }, void 0, false, {
                                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                                lineNumber: 383,
                                                columnNumber: 19
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                        lineNumber: 381,
                                        columnNumber: 17
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                                        position: [
                                            0,
                                            1.95,
                                            i === 0 ? -0.55 : 0.55
                                        ],
                                        "rotation-x": Math.PI / 2,
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                                args: [
                                                    0.24,
                                                    1.1,
                                                    0.24
                                                ]
                                            }, void 0, false, {
                                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                                lineNumber: 386,
                                                columnNumber: 19
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("meshStandardMaterial", {
                                                color: rColor
                                            }, void 0, false, {
                                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                                lineNumber: 387,
                                                columnNumber: 19
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                        lineNumber: 385,
                                        columnNumber: 17
                                    }, this)
                                ]
                            }, r, true, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 376,
                                columnNumber: 15
                            }, this);
                        })
                    ]
                }, void 0, true, {
                    fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                    lineNumber: 366,
                    columnNumber: 9
                }, this);
            }
        case "paint":
            return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("group", {
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        position: [
                            0,
                            1.35,
                            0
                        ],
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                args: [
                                    4.2,
                                    2.4,
                                    2.6
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 400,
                                columnNumber: 13
                            }, this),
                            body
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 399,
                        columnNumber: 11
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        position: [
                            0,
                            2.7,
                            0
                        ],
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                args: [
                                    4.4,
                                    0.3,
                                    2.8
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 404,
                                columnNumber: 13
                            }, this),
                            neutral
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 403,
                        columnNumber: 11
                    }, this),
                    [
                        -1.2,
                        1.2
                    ].map((px)=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                            position: [
                                px,
                                3.3,
                                0
                            ],
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("cylinderGeometry", {
                                    args: [
                                        0.25,
                                        0.25,
                                        0.9,
                                        12
                                    ]
                                }, void 0, false, {
                                    fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                    lineNumber: 409,
                                    columnNumber: 15
                                }, this),
                                dark
                            ]
                        }, px, true, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 408,
                            columnNumber: 13
                        }, this))
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 398,
                columnNumber: 9
            }, this);
        case "trim":
            return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("group", {
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        position: [
                            0,
                            0.5,
                            0
                        ],
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                args: [
                                    4.2,
                                    0.75,
                                    1.6
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 420,
                                columnNumber: 13
                            }, this),
                            body
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 419,
                        columnNumber: 11
                    }, this),
                    [
                        -1.4,
                        0,
                        1.4
                    ].map((px)=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                            position: [
                                px,
                                0.9,
                                1.45
                            ],
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                    args: [
                                        0.9,
                                        1.5,
                                        0.6
                                    ]
                                }, void 0, false, {
                                    fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                    lineNumber: 425,
                                    columnNumber: 15
                                }, this),
                                neutral
                            ]
                        }, px, true, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 424,
                            columnNumber: 13
                        }, this)),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        position: [
                            0,
                            2.2,
                            0
                        ],
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                args: [
                                    4.2,
                                    0.12,
                                    0.12
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 430,
                                columnNumber: 13
                            }, this),
                            dark
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 429,
                        columnNumber: 11
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 418,
                columnNumber: 9
            }, this);
        case "marry":
            return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("group", {
                children: [
                    [
                        [
                            -1.4,
                            -0.9
                        ],
                        [
                            1.4,
                            -0.9
                        ],
                        [
                            -1.4,
                            0.9
                        ],
                        [
                            1.4,
                            0.9
                        ]
                    ].map(([px, pz])=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                            position: [
                                px,
                                1.4,
                                pz
                            ],
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("cylinderGeometry", {
                                    args: [
                                        0.14,
                                        0.14,
                                        2.6,
                                        12
                                    ]
                                }, void 0, false, {
                                    fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                    lineNumber: 446,
                                    columnNumber: 15
                                }, this),
                                dark
                            ]
                        }, `${px}${pz}`, true, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 445,
                            columnNumber: 13
                        }, this)),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        position: [
                            0,
                            2.0,
                            0
                        ],
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                args: [
                                    3.2,
                                    0.35,
                                    2.2
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 451,
                                columnNumber: 13
                            }, this),
                            body
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 450,
                        columnNumber: 11
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        position: [
                            0,
                            0.65,
                            0
                        ],
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                args: [
                                    1.4,
                                    1,
                                    1.1
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 455,
                                columnNumber: 13
                            }, this),
                            body
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 454,
                        columnNumber: 11
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 438,
                columnNumber: 9
            }, this);
        case "qc":
            return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("group", {
                children: [
                    [
                        -1.6,
                        1.6
                    ].map((px)=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                            position: [
                                px,
                                1.45,
                                0
                            ],
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                    args: [
                                        0.4,
                                        2.7,
                                        2.4
                                    ]
                                }, void 0, false, {
                                    fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                    lineNumber: 466,
                                    columnNumber: 15
                                }, this),
                                body
                            ]
                        }, px, true, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 465,
                            columnNumber: 13
                        }, this)),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                        position: [
                            0,
                            2.95,
                            0
                        ],
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                                args: [
                                    3.6,
                                    0.4,
                                    2.4
                                ]
                            }, void 0, false, {
                                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                lineNumber: 471,
                                columnNumber: 13
                            }, this),
                            body
                        ]
                    }, void 0, true, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 470,
                        columnNumber: 11
                    }, this),
                    [
                        -0.6,
                        0.6
                    ].map((px)=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                            position: [
                                px,
                                0.25,
                                0
                            ],
                            "rotation-x": Math.PI / 2,
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("cylinderGeometry", {
                                    args: [
                                        0.18,
                                        0.18,
                                        1.8,
                                        16
                                    ]
                                }, void 0, false, {
                                    fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                                    lineNumber: 476,
                                    columnNumber: 15
                                }, this),
                                dark
                            ]
                        }, px, true, {
                            fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                            lineNumber: 475,
                            columnNumber: 13
                        }, this))
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 463,
                columnNumber: 9
            }, this);
        default:
            return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("mesh", {
                "position-y": 1,
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("boxGeometry", {
                        args: [
                            3,
                            2,
                            2
                        ]
                    }, void 0, false, {
                        fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                        lineNumber: 486,
                        columnNumber: 11
                    }, this),
                    body
                ]
            }, void 0, true, {
                fileName: "[project]/src/components/factory3d/Factory3D.tsx",
                lineNumber: 485,
                columnNumber: 9
            }, this);
    }
}
_c7 = StationBody;
var _c, _c1, _c2, _c3, _c4, _c5, _c6, _c7;
__turbopack_context__.k.register(_c, "Factory3D");
__turbopack_context__.k.register(_c1, "LabelProjector");
__turbopack_context__.k.register(_c2, "CameraRig");
__turbopack_context__.k.register(_c3, "Floor");
__turbopack_context__.k.register(_c4, "Conveyor");
__turbopack_context__.k.register(_c5, "Station");
__turbopack_context__.k.register(_c6, "BufferGauge");
__turbopack_context__.k.register(_c7, "StationBody");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),"[project]/src/components/factory3d/Factory3D.tsx [app-client] (ecmascript, next/dynamic entry)",(function(__turbopack_context__){

__turbopack_context__.n(__turbopack_context__.i("[project]/src/components/factory3d/Factory3D.tsx [app-client] (ecmascript)"));
})]);

//# sourceMappingURL=src_components_factory3d_Factory3D_tsx_00m740abld9gf._.js.map