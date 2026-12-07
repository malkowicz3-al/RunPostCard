// Pula zdjęć bieżni (public/gym, wygenerowane w ChatGPT): tło pocztówki dla biegów bez trasy.
export const GYM_PHOTOS = Array.from({ length: 5 }, (_, i) => `${import.meta.env.BASE_URL}gym/gym-${i + 1}.webp`);

export const randomGymIndex = (rand: () => number = Math.random) => Math.floor(rand() * GYM_PHOTOS.length);
