/**
 * Per-frame state shared between the player camera and the café, kept outside React. While the player (or a test camera) is
 * inside The Mountain Table the roof and ceiling are hidden, and walls between the camera and the room drop to a low stub.
 */
export const cafeView = { hideRoof: false };
