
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
    const previousBufferRef = useRef(null);


    previousBufferRef.current = buffer;

    useEffect(() => {
        if (!buffer) {
            return;
        }

        let cancelled = false;
        let createdLayer = null;

        const createLayer = async () => {
            try {
                const georaster = await parseGeoraster(buffer.slice(0));

                console.log("[GEORASTER PARSED]", {
                    width: georaster.width,
                    height: georaster.height,
                    numberOfRasters: georaster.numberOfRasters,
                    noDataValue: georaster.noDataValue,
                    projection: georaster.projection,
                    xmin: georaster.xmin,
                    xmax: georaster.xmax,
                    ymin: georaster.ymin,
                    ymax: georaster.ymax,
                    min: georaster.mins,
                    max: georaster.maxs
                });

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
                console.log("[LEAFLET LAYER ADDED]", {
                    id: createdLayer._leaflet_id,
                    activeLayer,
                    bufferSize: buffer.byteLength,
                    layerCount: map.hasLayer(createdLayer)
                });

                layerRef.current = createdLayer;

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

            if (createdLayer) {
                if (map.hasLayer(createdLayer)) {
                    map.removeLayer(createdLayer);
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
