import NodeCache from 'node-cache';

export const DOCTORS_CACHE_KEY = 'doctors:list';

// Cache doctors list in memory for 60 seconds
const doctorCache = new NodeCache({ stdTTL: 60, checkperiod: 120 });

export default doctorCache;
