
import sharp from 'sharp';

const filePath = '/media/soumen-pasari/One Touch/Shared/2026/01/images/DSC03402.JPG';

async function check() {
    try {
        const metadata = await sharp(filePath).metadata();
        console.log('Orientation:', metadata.orientation);
        console.log('Width:', metadata.width);
        console.log('Height:', metadata.height);
    } catch (e) {
        console.error(e);
    }
}

check();
