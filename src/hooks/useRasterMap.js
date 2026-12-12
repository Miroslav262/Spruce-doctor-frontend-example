
import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";

import parseGeoraster from "georaster";
import GeoRasterLayer from "georaster-layer-for-leaflet";
import proj4 from "proj4";

window.proj4 = proj4;

export default function useRasterMap({
                                         layers,
                                         opacity,
                                         fitKey,
                                         fittedKeyRef
                                     }) {
    const map = useMap();

    const layerRef = useRef(null);
    const opacityRef = useRef(opacity);

    opacityRef.current = opacity;

    const activeLayer = layers.activeLayer;
    const buffer = layers.buffers[activeLayer];

    useEffect(() => {
        function inspectLayers(event) {
            const rasterLayers = [];
            const allLayers = [];

            map.eachLayer(layer => {
                allLayers.push({
                    id: layer._leaflet_id,
                    type: layer.constructor?.name,
                    isGeoRaster: layer instanceof GeoRasterLayer,
                    hasRedraw: typeof layer.redraw === "function"
                });

                if (layer instanceof GeoRasterLayer) {
                    rasterLayers.push(layer);
                }
            });

            console.log(`[MAP ${event.type}]`, {
                zoom: map.getZoom(),
                rasterCount: rasterLayers.length,
                rasterIds: rasterLayers.map(layer => layer._leaflet_id),
                allLayers
            });
        }

        map.on("zoomstart", inspectLayers);
        map.on("zoomend", inspectLayers);

        return () => {
            map.off("zoomstart", inspectLayers);
            map.off("zoomend", inspectLayers);
        };
    }, [map]);

    useEffect(() => {
        if (!buffer) {
            return;
        }

        let cancelled = false;
        let createdLayer = null;

        const createLayer = async () => {
            try {
                const georaster = await parseGeoraster(
                    buffer.slice(0)
                );

                if (cancelled) return;

                const noDataValue = georaster.noDataValue;

                if (
                    noDataValue !== null &&
                    noDataValue !== undefined
                ) {
                    georaster.values = georaster.values.map(band =>
                        band.map(row =>
                            Array.from(row, value =>
                                value === noDataValue ? null : value
                            )
                        )
                    );

                    georaster.noDataValue = null;
                }

                if (cancelled) return;

                createdLayer = new GeoRasterLayer({
                    georaster,
                    opacity: opacityRef.current,
                    zIndex: 1,
                    resolution: 512,
                    resampleMethod: "nearest",
                    updateWhenZooming: false,
                    keepBuffer: 0
                });

                if (cancelled) return;

                map.addLayer(createdLayer);

                layerRef.current = createdLayer;

                console.log("[RASTER ADDED]", {
                    fitKey,
                    leafletId: createdLayer._leaflet_id,
                    bounds: createdLayer.getBounds()
                });

                if (
                    !fittedKeyRef ||
                    fittedKeyRef.current !== fitKey
                ) {
                    map.fitBounds(createdLayer.getBounds(), {
                        padding: [24, 24]
                    });

                    if (fittedKeyRef) {
                        fittedKeyRef.current = fitKey;
                    }
                }

                logRasterLayers(map, "AFTER ADD");

            } catch (error) {
                if (!cancelled) {
                    console.error(
                        "Не удалось отобразить GeoTIFF:",
                        error
                    );
                }
            }
        };

        createLayer();

        return () => {
            cancelled = true;

            if (createdLayer) {
                if (map.hasLayer(createdLayer)) {
                    map.removeLayer(createdLayer);
                }

                if (layerRef.current === createdLayer) {
                    layerRef.current = null;
                }
            }

            logRasterLayers(map, "AFTER REMOVE");
        };

    }, [
        buffer,
        map,
        fitKey,
        fittedKeyRef
    ]);

    useEffect(() => {
        const layer = layerRef.current;

        if (layer && map.hasLayer(layer)) {
            layer.setOpacity(opacity);
        }
    }, [opacity, map]);
}

function logRasterLayers(map, stage) {
    const rasterLayers = [];

    map.eachLayer(layer => {
        if (layer instanceof GeoRasterLayer) {
            rasterLayers.push(layer._leaflet_id);
        }
    });

    console.log(`[${stage}]`, {
        count: rasterLayers.length,
        layerIds: rasterLayers
    });
}
