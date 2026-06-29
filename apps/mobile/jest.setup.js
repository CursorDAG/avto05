// babel-preset-expo инлайнит EXPO_PUBLIC_* env в transform-time;
// выставляем до загрузки тестовых файлов, чтобы apiFetch резолвил
// предсказуемый baseUrl и не зависел от реального окружения разработчика.
process.env.EXPO_PUBLIC_API_BASE_URL = "https://test.api/v1";
