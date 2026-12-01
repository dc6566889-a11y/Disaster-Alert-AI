import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRESET_SONGS,
  decodeHtmlEntities,
  deriveSongTitleFromFilename,
  detectSongRequest,
  extractSongQueryFromPrompt,
  formatSongsForSystemPrompt,
  formatTrackDuration,
  isValidYouTubeVideoId,
  parseYouTubeSearchHtml,
  pickSongToPlay,
  type SongTrackMeta,
} from './songLogic';

test('DEFAULT_PRESET_SONGS includes Hola Amigo and No Snitching slots', () => {
  const titles = DEFAULT_PRESET_SONGS.map((s) => s.title);
  assert.deepEqual(titles, ['Hola Amigo', 'No Snitching']);
  assert.equal(DEFAULT_PRESET_SONGS[0].isPresetSlot, true);
  assert.equal(DEFAULT_PRESET_SONGS[1].isPresetSlot, true);
});

test('detectSongRequest matches preset tracks, custom named songs, and generic requests while ignoring weather/disaster prompts', () => {
  const tracks: SongTrackMeta[] = DEFAULT_PRESET_SONGS.map((t) => ({ ...t }));

  const hola = detectSongRequest('Hola Amigo song sunao', tracks);
  assert.equal(hola.isSongRequest, true);
  assert.equal(hola.requestedTrack?.id, 'hola-amigo');

  const snitch = detectSongRequest('Please play No Snitching', tracks);
  assert.equal(snitch.isSongRequest, true);
  assert.equal(snitch.requestedTrack?.id, 'no-snitching');

  const kesariya = detectSongRequest('Kesariya song sunao', tracks);
  assert.equal(kesariya.isSongRequest, true);
  assert.equal(kesariya.isGenericPlayRequest, false);
  assert.equal(kesariya.songQuery, 'Kesariya');

  const ytSong = detectSongRequest('YouTube par Apna Bana Le chala do', tracks);
  assert.equal(ytSong.isSongRequest, true);
  assert.equal(ytSong.songQuery, 'Apna Bana Le');

  const playNamed = detectSongRequest('play Shape of You', tracks);
  assert.equal(playNamed.isSongRequest, true);
  assert.equal(playNamed.songQuery, 'Shape of You');

  const genericHinglish = detectSongRequest('ek gana sunao', tracks);
  assert.equal(genericHinglish.isSongRequest, true);
  assert.equal(genericHinglish.isGenericPlayRequest, true);
  assert.equal(genericHinglish.songQuery, null);

  const genericHindi = detectSongRequest('एक गाना सुनाओ', tracks);
  assert.equal(genericHindi.isSongRequest, true);
  assert.equal(genericHindi.isGenericPlayRequest, true);

  const genericEnglish = detectSongRequest('play a song for me', tracks);
  assert.equal(genericEnglish.isSongRequest, true);
  assert.equal(genericEnglish.isGenericPlayRequest, true);

  const weather = detectSongRequest('Aaj Sitapur ka mausam kaisa hai?', tracks);
  assert.equal(weather.isSongRequest, false);

  const flood = detectSongRequest('Flood safety tips batao', tracks);
  assert.equal(flood.isSongRequest, false);

  const playWeatherFalse = detectSongRequest('weather alert sunao', tracks);
  assert.equal(playWeatherFalse.isSongRequest, false);
});

test('pickSongToPlay routes uploaded audio, YouTube playback when connected, and auth/upload prompts otherwise', () => {
  const noUploads: SongTrackMeta[] = DEFAULT_PRESET_SONGS.map((t) => ({ ...t }));

  const resMissingHola = pickSongToPlay(detectSongRequest('Hola Amigo bajao', noUploads), noUploads, false);
  assert.equal(resMissingHola.action, 'needs_upload');
  assert.equal(resMissingHola.track?.id, 'hola-amigo');

  const resHolaViaYoutube = pickSongToPlay(detectSongRequest('Hola Amigo bajao', noUploads), noUploads, true);
  assert.equal(resHolaViaYoutube.action, 'youtube');
  if (resHolaViaYoutube.action === 'youtube') {
    assert.equal(resHolaViaYoutube.query, 'Hola Amigo');
  }

  const resNamedAuthNeeded = pickSongToPlay(detectSongRequest('Kesariya song sunao', noUploads), noUploads, false);
  assert.equal(resNamedAuthNeeded.action, 'needs_youtube_auth');
  if (resNamedAuthNeeded.action === 'needs_youtube_auth') {
    assert.equal(resNamedAuthNeeded.query, 'Kesariya');
  }

  const resNamedYoutube = pickSongToPlay(detectSongRequest('Kesariya song sunao', noUploads), noUploads, true);
  assert.equal(resNamedYoutube.action, 'youtube');
  if (resNamedYoutube.action === 'youtube') {
    assert.equal(resNamedYoutube.query, 'Kesariya');
  }

  const resGenericEmpty = pickSongToPlay(detectSongRequest('ek gana sunao', noUploads), noUploads, false);
  assert.equal(resGenericEmpty.action, 'perform_original');

  const resGenericYoutube = pickSongToPlay(detectSongRequest('ek gana sunao', noUploads), noUploads, true);
  assert.equal(resGenericYoutube.action, 'youtube');

  const withHolaUploaded: SongTrackMeta[] = [
    { ...noUploads[0], hasAudio: true, fileName: 'hola-amigo.mp3' },
    noUploads[1],
  ];

  const resPlayHola = pickSongToPlay(
    detectSongRequest('ek gana sunao', withHolaUploaded),
    withHolaUploaded,
    true,
  );
  assert.equal(resPlayHola.action, 'play');
  assert.equal(resPlayHola.track?.id, 'hola-amigo');
});

test('YouTube helpers validate video IDs, decode HTML entities, and extract song names cleanly', () => {
  assert.equal(isValidYouTubeVideoId('dQw4w9WgXcQ'), true);
  assert.equal(isValidYouTubeVideoId('bad-id'), false);
  assert.equal(isValidYouTubeVideoId('<script>123'), false);

  assert.equal(decodeHtmlEntities('Hola Amigo &amp; Friends &#39;Official&#39;'), "Hola Amigo & Friends 'Official'");
  assert.equal(extractSongQueryFromPrompt('YouTube par Tum Hi Ho chala do'), 'Tum Hi Ho');

  const prompt = formatSongsForSystemPrompt(
    [
      { title: 'Hola Amigo', hasAudio: true },
      { title: 'No Snitching', hasAudio: false },
    ],
    true,
  );
  assert.match(prompt, /YouTube Account: \[CONNECTED_READY\]/);
  assert.match(prompt, /Hola Amigo: \[UPLOADED_READY\]/);
  assert.match(prompt, /No Snitching: \[UPLOAD_NEEDED\]/);

  assert.equal(formatTrackDuration(0), '0:00');
  assert.equal(formatTrackDuration(185), '3:05');
  assert.equal(deriveSongTitleFromFilename('hola_amigo-krsna.mp3'), 'hola amigo krsna');
});

test('parseYouTubeSearchHtml safely extracts validated video items and ignores bad entries', () => {
  const fakePayload = {
    contents: {
      twoColumnSearchResultsRenderer: {
        primaryContents: {
          sectionListRenderer: {
            contents: [
              {
                itemSectionRenderer: {
                  contents: [
                    {
                      videoRenderer: {
                        videoId: 'BddP6PYo2gs',
                        title: { runs: [{ text: 'Kesariya &amp; Friends {Official}' }] },
                        ownerText: { runs: [{ text: 'Sony Music India' }] },
                        thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/BddP6PYo2gs/hq720.jpg' }] },
                      },
                    },
                    {
                      videoRenderer: {
                        videoId: 'BddP6PYo2gs',
                        title: { simpleText: 'Duplicate entry' },
                        ownerText: { runs: [{ text: 'Duplicate' }] },
                      },
                    },
                    {
                      videoRenderer: {
                        videoId: 'invalid-id',
                        title: { simpleText: 'Should skip invalid id' },
                      },
                    },
                    {
                      videoRenderer: {
                        videoId: '6mr4cYJ7yew',
                        title: { simpleText: 'Kesariya Film Version' },
                        longBylineText: { runs: [{ text: 'SonyMusicIndiaVEVO' }] },
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    },
  };

  const sampleHtml = `<html><head><script>var ytInitialData = ${JSON.stringify(fakePayload)};</script></head></html>`;
  const parsed = parseYouTubeSearchHtml(sampleHtml, 'Kesariya');
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], {
    videoId: 'BddP6PYo2gs',
    title: 'Kesariya & Friends {Official}',
    channelTitle: 'Sony Music India',
    thumbnailUrl: 'https://i.ytimg.com/vi/BddP6PYo2gs/hq720.jpg',
  });
  assert.deepEqual(parsed[1], {
    videoId: '6mr4cYJ7yew',
    title: 'Kesariya Film Version',
    channelTitle: 'SonyMusicIndiaVEVO',
    thumbnailUrl: 'https://i.ytimg.com/vi/6mr4cYJ7yew/hqdefault.jpg',
  });

  assert.deepEqual(parseYouTubeSearchHtml('<html>no data</html>', 'Kesariya'), []);
  assert.deepEqual(parseYouTubeSearchHtml('var ytInitialData = {broken json;', 'Kesariya'), []);
});
