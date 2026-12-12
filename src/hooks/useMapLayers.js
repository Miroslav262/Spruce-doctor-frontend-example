import { useEffect, useState } from "react";

import useRaster from "./useRaster";

import { getForestAnalysisRaster } from "../api/analysisApi";

import {
    SPECIAL_LAYERS,
    TRAFFIC_LIGHT_LAYER
} from "../config/layers";

export default function useMapLayers(
    analysis,
    results,
    forestTask,
    rasterVersion,
    onError
) {
    const [activeLayer, setActiveLayer] = useState("index");
    const [selectedIndex, setSelectedIndex] = useState(null);

    const completed = analysis?.status === "COMPLETED";

    const indexNames = results
        .map(result => result.indexName)
        .filter(name => !SPECIAL_LAYERS.includes(name));

    const hasTraffic =
        forestTask?.sourceAnalysisId === analysis?.id &&
        forestTask?.status === "COMPLETED";

    const availableLayers = [
        ...(indexNames.length > 0 ? ["index"] : []),
        ...(hasTraffic ? ["traffic"] : [])
    ];

    useEffect(() => {
        if (availableLayers.length === 0) {
            return;
        }

        if (!availableLayers.includes(activeLayer)) {
            setActiveLayer(availableLayers[0]);
        }
    }, [
        activeLayer,
        hasTraffic,
        indexNames.length
    ]);

    const activeIndex =
        selectedIndex && indexNames.includes(selectedIndex)
            ? selectedIndex
            : indexNames[0] ?? null;

    const index = useRaster(
        analysis?.id,
        activeIndex,
        activeLayer === "index" &&
        completed &&
        Boolean(activeIndex),
        0,
        onError
    );

    const traffic = useRaster(
        forestTask?.id,
        TRAFFIC_LIGHT_LAYER,
        activeLayer === "traffic" && hasTraffic,
        rasterVersion,
        onError,
        getForestAnalysisRaster
    );

    console.log("[MAP LAYERS]", {
        activeLayer,
        selectedIndex,
        activeIndex,
        indexNames,
        indexBufferExists: Boolean(index.buffer),
        indexBufferSize: index.buffer?.byteLength
    });

    return {
        activeLayer,
        setActiveLayer,

        selectedIndex: activeIndex,
        setSelectedIndex,

        indexNames,
        hasTraffic,

        buffers: {
            index: index.buffer,
            traffic: traffic.buffer
        },

        loading: index.loading || traffic.loading
    };
}