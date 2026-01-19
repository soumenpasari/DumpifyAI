import * as tf from '@tensorflow/tfjs';
import * as mobilenet from '@tensorflow-models/mobilenet';

let model: mobilenet.MobileNet | null = null;
let isLoading = false;

export const loadModel = async () => {
    if (model) return model;
    if (isLoading) {
        // Simple polling if already loading
        while (isLoading) {
            await new Promise(resolve => setTimeout(resolve, 100));
            if (model) return model;
        }
    }

    try {
        isLoading = true;
        console.log('Loading MobileNet model...');
        model = await mobilenet.load();
        console.log('MobileNet model loaded.');
        return model;
    } catch (error) {
        console.error('Failed to load MobileNet model:', error);
        throw error;
    } finally {
        isLoading = false;
    }
};

export const classifyImage = async (imgElement: HTMLImageElement | HTMLVideoElement) => {
    const net = await loadModel();
    if (!net) throw new Error('Model not loaded');

    // Classify the image.
    const predictions = await net.classify(imgElement);
    return predictions;
};
