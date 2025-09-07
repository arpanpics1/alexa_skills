const Alexa = require('ask-sdk-core');
const https = require('https');

// Your songs JSON structure should be like:
// {
//   "baa baa black sheep": "https://baby-rhyme.netlify.app/BAA%20BAA%20BLACK%20SHEEP%20Children's%20Song%20with%20Lyrics.mp3",
//   "twinkle twinkle little star": "https://baby-rhyme.netlify.app/twinkle.mp3"
// }

const SONGS_JSON_URL = 'https://baby-rhyme.netlify.app/rhyme.json'; // Your JSON file URL
let songsDatabase = {};
let notFoundSongs = [];
let currentPlaylist = [];
let currentIndex = 0;

// Utility function to fetch songs from JSON
async function fetchSongs() {
    return new Promise((resolve, reject) => {
        https.get(SONGS_JSON_URL, (response) => {
            let data = '';
            response.on('data', (chunk) => data += chunk);
            response.on('end', () => {
                try {
                    songsDatabase = JSON.parse(data);
                    resolve(songsDatabase);
                } catch (error) {
                    reject(error);
                }
            });
        }).on('error', reject);
    });
}

// Utility function to find song by name (fuzzy matching)
function findSong(songName) {
    const lowerSongName = songName.toLowerCase();
    for (const [key, url] of Object.entries(songsDatabase)) {
        if (key.toLowerCase().includes(lowerSongName) || lowerSongName.includes(key.toLowerCase())) {
            return { name: key, url: url };
        }
    }
    return null;
}

// Launch Intent Handler
const LaunchRequestHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'LaunchRequest';
    },
    async handle(handlerInput) {
        try {
            await fetchSongs();
            const totalSongs = Object.keys(songsDatabase).length;
            const speakOutput = `Welcome to Baby Rhymes Player! I have ${totalSongs} songs available. You can say "play a song", "play random song", "play all songs", or ask for a specific song by name.`;
            
            return handlerInput.responseBuilder
                .speak(speakOutput)
                .reprompt(speakOutput)
                .getResponse();
        } catch (error) {
            return handlerInput.responseBuilder
                .speak('Sorry, I had trouble loading the songs. Please try again later.')
                .getResponse();
        }
    }
};

// Play Specific Song Intent
const PlaySongIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'PlaySongIntent';
    },
    async handle(handlerInput) {
        try {
            await fetchSongs();
            const songName = Alexa.getSlotValue(handlerInput.requestEnvelope, 'songName');
            
            if (!songName) {
                return handlerInput.responseBuilder
                    .speak('Please tell me which song you want to play.')
                    .reprompt('Which song would you like to hear?')
                    .getResponse();
            }
            
            const foundSong = findSong(songName);
            
            if (foundSong) {
                currentPlaylist = [foundSong];
                currentIndex = 0;
                
                return handlerInput.responseBuilder
                    .speak(`Playing ${foundSong.name}`)
                    .addAudioPlayerPlayDirective('REPLACE_ALL', foundSong.url, 'song_1', 0)
                    .getResponse();
            } else {
                // Add to not found list
                if (!notFoundSongs.includes(songName)) {
                    notFoundSongs.push(songName);
                }
                
                return handlerInput.responseBuilder
                    .speak(`Sorry, I couldn't find "${songName}" in my collection. It has been added to your request list. Would you like to hear a random song instead?`)
                    .reprompt('Would you like to hear a random song?')
                    .getResponse();
            }
        } catch (error) {
            return handlerInput.responseBuilder
                .speak('Sorry, I had trouble playing that song. Please try again.')
                .getResponse();
        }
    }
};

// Play Random Song Intent
const PlayRandomSongIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'PlayRandomSongIntent';
    },
    async handle(handlerInput) {
        try {
            await fetchSongs();
            const songKeys = Object.keys(songsDatabase);
            
            if (songKeys.length === 0) {
                return handlerInput.responseBuilder
                    .speak('No songs available to play.')
                    .getResponse();
            }
            
            const randomIndex = Math.floor(Math.random() * songKeys.length);
            const randomSongName = songKeys[randomIndex];
            const randomSongUrl = songsDatabase[randomSongName];
            
            currentPlaylist = [{ name: randomSongName, url: randomSongUrl }];
            currentIndex = 0;
            
            return handlerInput.responseBuilder
                .speak(`Playing random song: ${randomSongName}`)
                .addAudioPlayerPlayDirective('REPLACE_ALL', randomSongUrl, 'random_song', 0)
                .getResponse();
        } catch (error) {
            return handlerInput.responseBuilder
                .speak('Sorry, I had trouble playing a random song.')
                .getResponse();
        }
    }
};

// Play All Songs Intent (Sequential)
const PlayAllSongsIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'PlayAllSongsIntent';
    },
    async handle(handlerInput) {
        try {
            await fetchSongs();
            const songKeys = Object.keys(songsDatabase);
            
            if (songKeys.length === 0) {
                return handlerInput.responseBuilder
                    .speak('No songs available to play.')
                    .getResponse();
            }
            
            currentPlaylist = songKeys.map(name => ({
                name: name,
                url: songsDatabase[name]
            }));
            currentIndex = 0;
            
            const firstSong = currentPlaylist[0];
            
            return handlerInput.responseBuilder
                .speak(`Playing all songs. Starting with ${firstSong.name}`)
                .addAudioPlayerPlayDirective('REPLACE_ALL', firstSong.url, 'playlist_0', 0)
                .getResponse();
        } catch (error) {
            return handlerInput.responseBuilder
                .speak('Sorry, I had trouble starting the playlist.')
                .getResponse();
        }
    }
};

// List Not Found Songs Intent
const ListNotFoundSongsIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'ListNotFoundSongsIntent';
    },
    handle(handlerInput) {
        if (notFoundSongs.length === 0) {
            return handlerInput.responseBuilder
                .speak('No songs have been requested that I couldn\'t find.')
                .getResponse();
        }
        
        const songList = notFoundSongs.join(', ');
        return handlerInput.responseBuilder
            .speak(`The following songs were requested but not found: ${songList}`)
            .getResponse();
    }
};

// List Available Songs Intent
const ListAvailableSongsIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'ListAvailableSongsIntent';
    },
    async handle(handlerInput) {
        try {
            await fetchSongs();
            const songNames = Object.keys(songsDatabase);
            
            if (songNames.length === 0) {
                return handlerInput.responseBuilder
                    .speak('No songs are currently available.')
                    .getResponse();
            }
            
            const songList = songNames.slice(0, 10).join(', '); // Limit to first 10 songs
            const totalSongs = songNames.length;
            
            return handlerInput.responseBuilder
                .speak(`I have ${totalSongs} songs available. Here are some: ${songList}${totalSongs > 10 ? ' and more.' : '.'}`)
                .getResponse();
        } catch (error) {
            return handlerInput.responseBuilder
                .speak('Sorry, I had trouble listing the songs.')
                .getResponse();
        }
    }
};

// Audio Player Event Handlers
const AudioPlayerEventHandler = {
    canHandle(handlerInput) {
        return handlerInput.requestEnvelope.request.type.startsWith('AudioPlayer.');
    },
    handle(handlerInput) {
        const audioPlayerEventName = handlerInput.requestEnvelope.request.type.split('.')[1];
        
        switch (audioPlayerEventName) {
            case 'PlaybackFinished':
                // Play next song in playlist if available
                if (currentPlaylist.length > 1 && currentIndex < currentPlaylist.length - 1) {
                    currentIndex++;
                    const nextSong = currentPlaylist[currentIndex];
                    return handlerInput.responseBuilder
                        .addAudioPlayerPlayDirective('REPLACE_ALL', nextSong.url, `playlist_${currentIndex}`, 0)
                        .getResponse();
                }
                break;
            case 'PlaybackStopped':
            case 'PlaybackFailed':
                break;
        }
        
        return handlerInput.responseBuilder.getResponse();
    }
};

// Built-in Intent Handlers
const HelpIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.HelpIntent';
    },
    handle(handlerInput) {
        const speakOutput = `You can say "play baa baa black sheep", "play random song", "play all songs", "list my songs", or "what songs couldn't you find". What would you like to do?`;

        return handlerInput.responseBuilder
            .speak(speakOutput)
            .reprompt(speakOutput)
            .getResponse();
    }
};

const CancelAndStopIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && (Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.CancelIntent'
                || Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.StopIntent');
    },
    handle(handlerInput) {
        return handlerInput.responseBuilder
            .speak('Goodbye!')
            .addAudioPlayerStopDirective()
            .getResponse();
    }
};

// Audio Control Intents
const ResumeIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.ResumeIntent';
    },
    handle(handlerInput) {
        return handlerInput.responseBuilder
            .addAudioPlayerPlayDirective('RESUME')
            .getResponse();
    }
};

const PauseIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.PauseIntent';
    },
    handle(handlerInput) {
        return handlerInput.responseBuilder
            .addAudioPlayerStopDirective()
            .getResponse();
    }
};

const NextIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.NextIntent';
    },
    handle(handlerInput) {
        if (currentPlaylist.length > 1 && currentIndex < currentPlaylist.length - 1) {
            currentIndex++;
            const nextSong = currentPlaylist[currentIndex];
            return handlerInput.responseBuilder
                .speak(`Playing ${nextSong.name}`)
                .addAudioPlayerPlayDirective('REPLACE_ALL', nextSong.url, `playlist_${currentIndex}`, 0)
                .getResponse();
        }
        
        return handlerInput.responseBuilder
            .speak('No more songs in the playlist.')
            .getResponse();
    }
};

const PreviousIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.PreviousIntent';
    },
    handle(handlerInput) {
        if (currentIndex > 0) {
            currentIndex--;
            const previousSong = currentPlaylist[currentIndex];
            return handlerInput.responseBuilder
                .speak(`Playing ${previousSong.name}`)
                .addAudioPlayerPlayDirective('REPLACE_ALL', previousSong.url, `playlist_${currentIndex}`, 0)
                .getResponse();
        }
        
        return handlerInput.responseBuilder
            .speak('This is the first song in the playlist.')
            .getResponse();
    }
};

const FallbackIntentHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
            && Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.FallbackIntent';
    },
    handle(handlerInput) {
        const speakOutput = 'Sorry, I don\'t know about that. You can ask me to play a song, play a random song, or play all songs.';

        return handlerInput.responseBuilder
            .speak(speakOutput)
            .reprompt(speakOutput)
            .getResponse();
    }
};

const SessionEndedRequestHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'SessionEndedRequest';
    },
    handle(handlerInput) {
        console.log(`~~~~ Session ended: ${JSON.stringify(handlerInput.requestEnvelope)}`);
        return handlerInput.responseBuilder.getResponse();
    }
};

const IntentReflectorHandler = {
    canHandle(handlerInput) {
        return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest';
    },
    handle(handlerInput) {
        const intentName = Alexa.getIntentName(handlerInput.requestEnvelope);
        const speakOutput = `You just triggered ${intentName}`;

        return handlerInput.responseBuilder
            .speak(speakOutput)
            .getResponse();
    }
};

const ErrorHandler = {
    canHandle() {
        return true;
    },
    handle(handlerInput, error) {
        const speakOutput = 'Sorry, I had trouble doing what you asked. Please try again.';
        console.log(`~~~~ Error handled: ${JSON.stringify(error)}`);

        return handlerInput.responseBuilder
            .speak(speakOutput)
            .reprompt(speakOutput)
            .getResponse();
    }
};

exports.handler = Alexa.SkillBuilders.custom()
    .addRequestHandlers(
        LaunchRequestHandler,
        PlaySongIntentHandler,
        PlayRandomSongIntentHandler,
        PlayAllSongsIntentHandler,
        ListNotFoundSongsIntentHandler,
        ListAvailableSongsIntentHandler,
        AudioPlayerEventHandler,
        HelpIntentHandler,
        CancelAndStopIntentHandler,
        ResumeIntentHandler,
        PauseIntentHandler,
        NextIntentHandler,
        PreviousIntentHandler,
        FallbackIntentHandler,
        SessionEndedRequestHandler,
        IntentReflectorHandler
    )
    .addErrorHandlers(ErrorHandler)
    .withCustomUserAgent('baby-rhymes-player/v1.0')
    .lambda();
