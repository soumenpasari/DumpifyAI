
import axios from 'axios';

const AI_URL = 'http://localhost:8000';
const AI_URL_IPV4 = 'http://127.0.0.1:8000';

const check = async (url: string) => {
    console.log(`Checking ${url}/health ...`);
    try {
        const res = await axios.get(`${url}/health`, { timeout: 2000 });
        console.log(`Success: ${res.status}`, res.data);
    } catch (error: any) {
        console.error(`Failed: ${error.message}`);
        if (error.code) console.error(`Code: ${error.code}`);
    }
};

const run = async () => {
    await check(AI_URL);
    await check(AI_URL_IPV4);
};

run();
