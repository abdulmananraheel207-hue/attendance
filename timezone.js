const { toZonedTime, formatInTimeZone } = require('date-fns-tz');

const PAKISTAN_TZ = 'Asia/Karachi';

/**
 * Get current time in Pakistan timezone
 * @returns {Date} Current time in Pakistan timezone
 */
const getPakistanTime = () => {
    const now = new Date();
    return toZonedTime(now, PAKISTAN_TZ);
};

/**
 * Convert a date to Pakistan timezone
 * @param {Date} date - The date to convert
 * @returns {Date} Date converted to Pakistan timezone
 */
const convertToPakistanTime = (date) => {
    if (!date) return null;
    return toZonedTime(new Date(date), PAKISTAN_TZ);
};

/**
 * Format date in Pakistan timezone
 * @param {Date} date - The date to format
 * @param {string} format - The date format pattern
 * @returns {string} Formatted date string
 */
const formatDateInPakistan = (date, format = 'yyyy-MM-dd HH:mm:ss') => {
    if (!date) return null;
    return formatInTimeZone(new Date(date), PAKISTAN_TZ, format);
};

/**
 * Get current date in YYYY-MM-DD format in Pakistan timezone
 * @returns {string} Current date as YYYY-MM-DD
 */
const getTodayDatePakistan = () => {
    return formatDateInPakistan(new Date(), 'yyyy-MM-dd');
};

/**
 * Get current time in HH:MM:SS format in Pakistan timezone
 * @returns {string} Current time as HH:MM:SS
 */
const getCurrentTimePakistan = () => {
    return formatDateInPakistan(new Date(), 'HH:mm:ss');
};

/**
 * Get day name from date in Pakistan timezone
 * @param {Date} date - The date to check
 * @returns {string} Day name (e.g., 'monday', 'tuesday')
 */
const getDayNamePakistan = (date = new Date()) => {
    const pakistanTime = toZonedTime(new Date(date), PAKISTAN_TZ);
    const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    return dayNames[pakistanTime.getDay()];
};

module.exports = {
    getPakistanTime,
    convertToPakistanTime,
    formatDateInPakistan,
    getTodayDatePakistan,
    getCurrentTimePakistan,
    getDayNamePakistan,
    PAKISTAN_TZ
};
