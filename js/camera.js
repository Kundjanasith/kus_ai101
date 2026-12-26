// Opens the camera and shows it in a <video>.
export class Camera {
  constructor(video) {
    this.video = video;
    this.facing = 'user';
    this.turn = 0; // goes up on every start/stop, so a slow start can tell it was cancelled
  }

  get on() { return !!this.stream; }

  // Returns true when the camera is running, false if it was cancelled meanwhile.
  async start() {
    this.stop();
    const turn = this.turn;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('The camera only works on an https:// page or on localhost.');
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.facing, width: { ideal: 640 }, height: { ideal: 480 } } });
    } catch (e) {
      throw new Error({
        NotAllowedError: 'The camera is blocked. Allow it in your browser’s address bar, then try again.',
        NotFoundError: 'No camera was found on this device.',
        NotReadableError: 'Another app is using the camera. Close it, then try again.',
      }[e.name] ?? 'The camera could not be opened.');
    }
    if (turn !== this.turn) { stream.getTracks().forEach((t) => t.stop()); return false; }
    this.stream = stream;
    this.video.srcObject = stream;
    // Show a selfie view like a mirror. Saved pictures are not flipped.
    this.video.classList.toggle('mirror', stream.getVideoTracks()[0].getSettings().facingMode !== 'environment');
    try { await this.video.play(); } catch (e) { if (turn === this.turn) throw e; }
    return turn === this.turn;
  }

  flip() {
    this.facing = this.facing === 'user' ? 'environment' : 'user';
    return this.start();
  }

  stop() {
    this.turn++;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }
}

export async function hasTwoCameras() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === 'videoinput').length > 1;
}
