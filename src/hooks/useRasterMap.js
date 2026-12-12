
import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";

import parseGeoraster from "georaster";
import GeoRasterLayer from "georaster-layer-for-leaflet";
import { fromArrayBuffer } from "geotiff";

import proj4 from "proj4";

window.proj4 = proj4;

async function getTrafficColorFunction(buffer, georaster) {
    const tiff = await fromArrayBuffer(buffer.slice(0));
    const image = await tiff.getImage();

    const fileDirectory = image.fileDirectory;

    let colorMap;

    if (typeof fileDirectory.loadValue === "function") {
        if (!fileDirectory.hasTag("ColorMap")) {
            throw new Error(
                "В GeoTIFF отсутствует цветовая таблица ColorMap"
            );
        }

        colorMap = await fileDirectory.loadValue("ColorMap");
    } else {
        colorMap = fileDirectory.ColorMap;
    }

    if (!colorMap || colorMap.length % 3 !== 0) {
        throw new Error(
            "Не удалось прочитать цветовую таблицу GeoTIFF"
        );
    }

    const colorCount = colorMap.length / 3;
    const noDataValue = georaster.noDataValue;

    return ([value]) => {
        if (
            value === null ||
            value === undefined ||
            !Number.isFinite(value) ||
            value === noDataValue ||
            value === 255 ||
            value === -1
        ) {
            return null;
        }

        const index = Math.trunc(value);

        if (index < 0 || index >= colorCount) {
            return null;
        }

        const red = Math.round(
            colorMap[index] / 257
        );

        const green = Math.round(
            colorMap[index + colorCount] / 257
        );

        const blue = Math.round(
            colorMap[index + colorCount * 2] / 257
        );

        return `rgb(${red}, ${green}, ${blue})`;
    };
}

function getGrayscaleColorFunction(georaster) {
    const min = georaster.mins[0];
    const max = georaster.maxs[0];
    const range = max - min;

    const noDataValue = georaster.noDataValue;

    return ([value]) => {
        if (
            value === null ||
            value === undefined ||
            !Number.isFinite(value) ||
            value === noDataValue
        ) {
            return null;
        }

        const normalized = range === 0
            ? 0
            : Math.max(
                0,
                Math.min(1, (value - min) / range)
            );

        const intensity = Math.round(
            normalized * 255
        );

        return `rgb(${intensity}, ${intensity}, ${intensity})`;
    };
}


export default function useRasterMap({
                                         layers,
                                         opacity,
                                         fitKey,
                                         fittedKeyRef
                                     }) {
    const map = useMap();

    const layerRef = useRef(null);

    const activeLayer = layers.activeLayer;
    const buffer = layers.buffers[activeLayer];

    useEffect(() => {
        if (!buffer) return;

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

                const pixelValuesToColorFn =
                    activeLayer === "traffic"
                        ? await getTrafficColorFunction(
                            buffer,
                            georaster
                        )
                        : getGrayscaleColorFunction(georaster);

                if (cancelled) return;

                createdLayer = new GeoRasterLayer({
                    georaster,
                    pixelValuesToColorFn,
                    opacity,
                    zIndex: 1,
                    resolution: 512,
                    resampleMethod: "nearest",
                    updateWhenZooming: false,
                    keepBuffer: 0
                });

                if (cancelled) return;

                map.addLayer(createdLayer);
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
        activeLayer,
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
