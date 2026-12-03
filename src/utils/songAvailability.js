// Shared by the song list and common-area reward calculation.
export const LIMITED_SONG_IDS = [707, 708, 709];
export const isRegularSong = song => !LIMITED_SONG_IDS.includes(Number(song.id));

// 관리자는 출시 전 곡도 점수 계산·곡 선택에서 볼 수 있다.
let unreleasedSongsVisible = false;
export const setUnreleasedSongsVisible = visible => { unreleasedSongsVisible = Boolean(visible); };
export const areUnreleasedSongsVisible = () => unreleasedSongsVisible;

// 날짜만 있는 출시일은 한국시간 15시, 3D MV가 있는 하코곡은 21시에 공개된 것으로 본다.
const isUnitSongWith3D = song => song.classification === '하코곡'
    && (Number(song.mv) === 3 || /3D/.test(String(song.mv_type || '')));

export function songReleaseAt(song) {
    if (Number(song.publishedAt) > 0) return Number(song.publishedAt);
    const date = String(song.release_date || song.publishedAt || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
    if (!date) return Infinity;
    const hour = isUnitSongWith3D(song) ? '21' : '15';
    return Date.parse(`${date[1]}-${date[2].padStart(2, '0')}-${date[3].padStart(2, '0')}T${hour}:00:00+09:00`);
}

export function countSongAvailability(songs, now = Date.now()) {
    const regular = new Map(songs.filter(isRegularSong).map(song => [Number(song.id), song]));
    let released = 0, upcoming = 0;
    for (const song of regular.values()) {
        const releaseAt = songReleaseAt(song);
        if (releaseAt <= now) released++;
        else if (Number.isFinite(releaseAt)) upcoming++;
    }
    return { released, upcoming };
}
