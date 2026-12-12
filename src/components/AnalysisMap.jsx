
import { useRef, useState } from "react";
import {
    MapContainer,
    TileLayer
} from "react-leaflet";

import MapDrawing from "./map/MapDrawing";
import DrawingControls from "./map/DrawingControls";
import AreaSummary from "./map/AreaSummary";

import LayerPanel from "./LayerPanel";
import GeoJsonPanel from "./GeoJsonPanel";

import useRasterMap from "../hooks/useRasterMap";

import { validatePolygon } from "../utils/geo";


function MapContents({
                         layers,
                         opacity,
                         fitProps,
                         points,
                         closed,
                         drawing,
                         invalid,
                         onAdd,
                         onMove,
                         onClose
                     }) {
    console.log("[MAP CONTENTS]", {
        activeLayer: layers.activeLayer,
        selectedIndex: layers.selectedIndex,

        indexBufferExists: Boolean(layers.buffers.index),
        indexBufferSize: layers.buffers.index?.byteLength ?? null,

        trafficBufferExists: Boolean(layers.buffers.traffic),
        trafficBufferSize: layers.buffers.traffic?.byteLength ?? null
    });

    useRasterMap({
        layers,
        opacity,
        ...fitProps
    });

    return (
        <MapDrawing
            points={points}
            closed={closed}
            drawing={drawing}
            invalid={invalid}
            onAdd={onAdd}
            onMove={onMove}
            onClose={onClose}
        />
    );
}


export default function AnalysisMap({
                                        analysisId,
                                        points,
                                        onPointsChange,
                                        closed,
                                        onClosedChange,
                                        layers
                                    }) {
    const [drawing, setDrawing] = useState(false);
    const [notice, setNotice] = useState("");
    const [opacity, setOpacity] = useState(0.75);

    const fittedKeyRef = useRef(null);

    if (!analysisId) {
        fittedKeyRef.current = null;
    }

    const canClose = !closed && points.length >= 3;

    const validation = closed ? validatePolygon(points) : null;
    const invalid = validation && !validation.valid;

    const hasAnyLayer =
        layers.indexNames.length > 0 ||
        layers.hasTraffic;

    function addPoint(point) {
        if (closed) return;

        setNotice("");
        onPointsChange([...points, point]);
    }

    function movePoint(index, latlng) {
        onPointsChange(
            points.map((point, i) =>
                i === index
                    ? [latlng.lat, latlng.lng]
                    : point
            )
        );
    }

    function closePolygon() {
        if (!canClose) return;

        const result = validatePolygon(points);

        if (!result.valid) {
            setNotice(result.error);
            return;
        }

        setNotice("");
        onClosedChange(true);
        setDrawing(false);
    }

    function undoPoint() {
        setNotice("");
        onPointsChange(points.slice(0, -1));
        onClosedChange(false);
    }

    function clearPoints() {
        setNotice("");
        onPointsChange([]);
        onClosedChange(false);
        setDrawing(false);
    }

    let summary;

    if (notice) {
        summary = { tone: "error", text: notice };
    } else if (closed && invalid) {
        summary = { tone: "error", text: validation.error };
    } else if (closed) {
        summary = {
            tone: "ok",
            text: `Область выбрана: ${points.length} вершин, ≈ ${validation.areaKm2.toFixed(1)} км². Вершины можно перетаскивать.`
        };
    } else if (points.length > 0) {
        summary = {
            tone: "info",
            text:
                points.length < 3
                    ? `Поставлено точек: ${points.length}. Нужно минимум 3.`
                    : `Точек: ${points.length}. Кликните по первой точке или нажмите «Замкнуть».`
        };
    } else {
        summary = {
            tone: "info",
            text: "Нажмите «Рисовать» и кликайте по карте, чтобы отметить территорию."
        };
    }

    const fitProps = {
        fitKey: analysisId,
        fittedKeyRef
    };

    return (
        <section className="workspace">
            <div className="workspace-main">
                <div className={`map-card ${drawing ? "drawing" : ""}`}>
                    <MapContainer
                        center={[53.9, 27.5667]}
                        zoom={7}
                        scrollWheelZoom
                        className="analysis-map"
                    >
                        <TileLayer
                            className="osm-tiles"
                            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                        />

                        <MapContents
                            layers={layers}
                            opacity={opacity}
                            fitProps={fitProps}
                            points={points}
                            closed={closed}
                            drawing={drawing}
                            invalid={invalid}
                            onAdd={addPoint}
                            onMove={movePoint}
                            onClose={closePolygon}
                        />
                    </MapContainer>

                    {drawing && (
                        <div className="map-overlay map-hint">
                            ✎ Режим рисования · точек: {points.length}
                        </div>
                    )}

                    {layers.loading && (
                        <div className="map-overlay map-badge">
                            Загрузка слоя…
                        </div>
                    )}
                </div>

                <GeoJsonPanel
                    points={points}
                    onPointsChange={onPointsChange}
                    closed={closed}
                    onClosedChange={onClosedChange}
                />
            </div>

            <aside className="workspace-side">
                <section className="panel tool-panel">
                    <h2 className="tool-title">
                        <span className="step">1</span>
                        Область анализа
                    </h2>

                    <DrawingControls
                        drawing={drawing}
                        closed={closed}
                        canClose={canClose}
                        hasPoints={points.length > 0}
                        onToggleDrawing={() =>
                            setDrawing(value => !value)
                        }
                        onClose={closePolygon}
                        onUndo={undoPoint}
                        onClear={clearPoints}
                    />

                    <AreaSummary summary={summary} />
                </section>

                <LayerPanel
                    layers={layers}
                    hasAnyLayer={hasAnyLayer}
                    opacity={opacity}
                    setOpacity={setOpacity}
                />
            </aside>
        </section>
    );
}
