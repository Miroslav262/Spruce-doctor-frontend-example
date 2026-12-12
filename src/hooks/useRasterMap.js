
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

                createdLayer.on("loading", () => {
                    console.log("[RASTER LOADING]", {
                        zoom: map.getZoom(),
                        id: createdLayer._leaflet_id
                    });
                });

                createdLayer.on("load", () => {
                    console.log("[RASTER LOAD]", {
                        zoom: map.getZoom(),
                        id: createdLayer._leaflet_id
                    });
                });

                createdLayer.on("tileerror", event => {
                    console.error("[RASTER TILE ERROR]", event);
                });

                if (cancelled) return;

                map.addLayer(createdLayer);

                layerRef.current = createdLayer;

                console.log("[RASTER ADDED]", {
                    fitKey,
                    leafletId: createdLayer._leaflet_id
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

            console.log("[RASTER CLEANUP]", {
                id: createdLayer?._leaflet_id,
                exists: createdLayer
                    ? map.hasLayer(createdLayer)
                    : false,
                currentLayerId: layerRef.current?._leaflet_id
            });

            if (createdLayer) {
                if (map.hasLayer(createdLayer)) {
                    map.removeLayer(createdLayer);

                    console.log("[RASTER REMOVED]", {
                        id: createdLayer._leaflet_id,
                        stillExists: map.hasLayer(createdLayer)
                    });
                }

                if (layerRef.current === createdLayer) {
                    layerRef.current = null;
                }
            }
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
