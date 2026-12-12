
import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";

import parseGeoraster from "georaster";
import GeoRasterLayer from "georaster-layer-for-leaflet";
import proj4 from "proj4";

window.proj4 = proj4;

async function getTrafficColorFunction(georaster) {
    const tiff = georaster._geotiff;

    if (!tiff?.getImage) {
        throw new Error(
            "Не удалось получить исходный GeoTIFF для чтения ColorMap"
        );
    }

    const image = await tiff.getImage();
    const fileDirectory = image.fileDirectory;

    const colorMap =
        fileDirectory.ColorMap ??
        (
            typeof fileDirectory.loadValue === "function"
                ? await fileDirectory.loadValue("ColorMap")
                : null
        );

    if (!colorMap || colorMap.length % 3 !== 0) {
        throw new Error(
            "В GeoTIFF отсутствует корректная цветовая таблица ColorMap"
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
            value === 255
        ) {
            return null;
        }

        const index = Math.trunc(value);

        if (index < 0 || index >= colorCount) {
            return null;
        }

        const red = Math.round(
            colorMap[index] * 255 / 65535
        );

        const green = Math.round(
            colorMap[index + colorCount] * 255 / 65535
        );

        const blue = Math.round(
            colorMap[index + colorCount * 2] * 255 / 65535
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

        const intensity = Math.round(normalized * 255);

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
    const opacityRef = useRef(opacity);

    opacityRef.current = opacity;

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

                const pixelValuesToColorFn =
                    activeLayer === "traffic"
                        ? await getTrafficColorFunction(georaster)
                        : getGrayscaleColorFunction(georaster);

                if (cancelled) return;

                createdLayer = new GeoRasterLayer({
                    georaster,
                    pixelValuesToColorFn,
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
