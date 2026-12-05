import { Compass } from "./compass";
import { mount } from "clay/ui";
import { useLayoutEffect } from "react";

function GuideRow({ action, binding }: { action: string; binding: string }): JSX.Element {
    return <div className="guide-row"><span>{action}</span><b>{binding}</b></div>;
}

function GunMeter(): JSX.Element {
    return <div id="gun-meter" className="gun-meter" role="meter" aria-label="Gun heat"
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
        <img className="store-icon" src="assets/graphics/gun.png" alt=""/>
        <span id="gun-status">GUN HEAT</span>
        <span className="heat-bars">
            <i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>
        </span>
    </div>;
}

function PauseMenu(): JSX.Element {
    return <div id="pause-menu" className="pause-menu" role="dialog" aria-label="Flight paused">
        <div className="pause-content">
            <div className="pause-heading"><i></i><h1>PAUSED</h1><i></i></div>
            <div id="desktop-guide"><div className="guide-columns">
                <section><h2>FLIGHT CONTROLS</h2>
                <GuideRow action="Aim" binding="MOUSE"/>
                <GuideRow action="Pitch up / down" binding="S / W"/>
                <GuideRow action="Roll left / right" binding="A / D"/>
                <GuideRow action="Rudder left / right" binding="Q / E"/>
                <GuideRow action="Throttle / afterburner" binding="SHIFT / CTRL"/>
                <GuideRow action="Flaps / step flaps" binding="F / [ ]"/>
                <GuideRow action="Landing gear / airbrake" binding="G / H"/>
                </section><section><h2>VIEW &amp; WEAPONS</h2>
                <GuideRow action="Look around" binding="HOLD C + MOUSE"/>
                <GuideRow action="Zoom" binding="HOLD RMB"/>
                <GuideRow action="Fire gun" binding="LEFT CLICK / HOLD"/>
                <GuideRow action="Seeker / launch" binding="ALT+X / SPACE"/>
                <GuideRow action="Drop flares" binding="X"/>
                <GuideRow action="Manual missile / bomb" binding="1 / 2"/>
                </section></div>
            </div>
            <div id="touch-guide"><h2>FLIGHT CONTROLS</h2>
                <GuideRow action="Steer" binding="DRAG"/>
                <GuideRow action="Fire gun" binding="HOLD GUN"/>
                <GuideRow action="Barrel roll" binding="TAP ROLL"/>
                <GuideRow action="Afterburners" binding="HOLD BOOST"/>
                <GuideRow action="Search / fire locked missile" binding="TAP MSL"/>
                <GuideRow action="Drop bomb / flare" binding="TAP BOMB / FLR"/>
            </div>
            <button className="menu-sound" id="sound" aria-label="Toggle sound">
                <span>Sound</span><span><img id="speaker" src="assets/graphics/sound-on.png"/><b id="sound-state">ON</b></span>
            </button>
            <button id="leave-local" className="menu-back">Return to match setup</button>
            <button id="resume" className="resume">
                <i className="caret"></i><span>RESUME FLIGHT</span><small id="resume-key">ESC</small>
            </button>
            <div className="pause-exit-actions">
                <button id="main-menu" className="menu-back">Main Menu</button>
                <button id="quit-game" className="menu-back">Quit Game</button>
            </div>
        </div>
    </div>;
}

function MatchOptions(): JSX.Element {
    return <div id="briefing">
        <section className="match-panel" aria-label="Match information">
            <button id="back-to-modes" className="menu-back">‹  Back</button>
            <img className="brief-title" src="assets/graphics/title.png" alt="Patrol"/>
            <h1 id="brief-mode">Singleplayer</h1>
            <button id="network-start" className="launch-flight">Start Match</button>
            <p id="guest-wait" className="setup-status">Waiting for the host to start.</p>
            <div id="room-actions">
                <button id="create-room">Create Room</button><button id="join-room">Join Room</button>
            </div>
            <div id="room-form">
                <label>Callsign<input id="room-callsign" type="text" defaultValue="Pilot" maxLength={20}/></label>
                <label id="room-address-label">Host LAN / VPN IPv4 address<input id="room-address" type="text" placeholder="e.g. 100.64.0.10"/></label>
                <button id="room-submit" className="launch-flight">Create Room</button>
                <p id="room-feedback" role="status"></p>
            </div>
            <div id="solo-options">
                <div className="match-row"><span>Mission</span><b>Free-for-all</b></div>
                <div className="match-row"><span>Bot pilots</span><div className="bot-stepper">
                    <button id="solo-bot-less" aria-label="Remove one bot">−</button><b id="solo-bot-count">1</b>
                    <button id="solo-bot-more" aria-label="Add one bot">+</button></div></div>
                <div className="match-row"><span>Time limit</span><b>Unlimited</b></div>
            </div>
            <div id="multi-options">
                <button id="rule-mode" className="match-row"><span>Mode</span><b id="rule-mode-value">Team patrol</b></button>
                <button id="rule-slots" className="match-row"><span>Player slots</span><b id="rule-slots-value">4</b></button>
                <button id="rule-team" className="match-row"><span>Your team</span><b id="rule-team-value">Blue</b></button>
                <button id="rule-time" className="match-row"><span>Time limit</span><b id="rule-time-value">10 min</b></button>
                <div className="match-row"><span>Bot pilots</span><div className="bot-stepper">
                    <button id="bot-less" aria-label="Remove one bot">−</button><b id="bot-count">2</b>
                    <button id="bot-more" aria-label="Add one bot">+</button></div></div>
                <div className="setup-status" id="start-count">6 of 10 starts reserved</div>
                <div id="lobby-roster" aria-label="Lobby pilots" aria-live="polite"></div>
                <button id="local-launch" className="launch-flight">Fly local match</button>
            </div>
            <button id="launch" className="launch-flight"><i className="caret"></i>Fly patrol</button>
        </section>
        <div className="brief-pickers">
        <div className="plane-picker">
            <button id="aircraft-prev" aria-label="Previous aircraft">‹</button>
            <span id="selected-aircraft" aria-live="polite">F-4C Phantom II</span>
            <button id="aircraft-next" aria-label="Next aircraft">›</button>
        </div>
        <div className="plane-picker map-picker">
            <button id="map-prev" aria-label="Previous map">‹</button>
            <span id="map-name" aria-live="polite">Lake Country</span>
            <button id="map-choice" aria-label="Next map">›</button>
        </div>
        </div>
    </div>;
}

function FlightDeck({ onReady }: {onReady: () => void}): JSX.Element {
    useLayoutEffect(() => { onReady(); }, []);
    return <div className="deck">
        <div id="in-flight-hud">
            <div id="flight-instruments">
                <div className="heading-status">
                    <Compass/>
                    <span id="threat-warning"></span>
                    <span id="patrol-mission"></span>
                    <span id="area-warning"></span>
                </div>
                <div id="gun-lead" aria-hidden="true">
                    <i className="lead-ring"></i>
                    <div className="lead-dashes"><i></i><i></i><i></i><i></i><i></i></div>
                </div>
                <i id="seeker-marker"></i>
                <span id="aircraft-label"></span>
                <span id="combat-result"></span>
                <div id="aim-hud" className="aim-hud" aria-hidden="true">
                    <i id="gun-dot" className="aim-center"></i><i id="aim-point" className="aim-point"></i>
                </div>
                <div className="flight-corner">
                    <div className="touch-pad" id="touch-pad">
                        <button id="brake-btn" aria-label="Toggle airbrakes">BRK</button>
                        <button id="flare-btn" aria-label="Release flare burst">FLR</button>
                        <button id="bomb-btn" aria-label="Drop bomb">BOMB</button>
                        <button id="gun-btn" aria-label="Fire gun">GUN</button><button id="roll-btn">ROLL</button>
                        <button id="boost-btn">BOOST</button><button id="fire-btn" aria-label="Fire missile">MSL</button>
                    </div>
                    <div id="flight-status" className="flight-status">
                        <span id="throttle">THR 100%</span><span id="airframe-status"></span><span id="seeker-status"></span>
                        <div className="stores" id="stores" role="group" aria-label="Weapon status">
                            <GunMeter/>
                            <div className="store-row">
                                <img className="store-icon" src="assets/graphics/flare.png" alt=""/>
                                <span id="flare-status">FLR 5/5</span>
                            </div>
                            <div className="store-row missile-count">
                                <span className="pylons" aria-hidden="true">
                                    <img id="m0" src="assets/graphics/missile.png" alt=""/><img id="m1" src="assets/graphics/missile.png" alt=""/>
                                    <img id="m2" src="assets/graphics/missile.png" alt=""/><img id="m3" src="assets/graphics/missile.png" alt=""/>
                                </span>
                                <span id="missile-stock">MSL 4/4</span>
                            </div>
                            <div id="bomb-status" className="bomb-status">
                                <img className="store-icon" src="assets/graphics/bomb.png" alt=""/>
                                <span id="bomb-stock">BOMB 1/1</span>
                                <span className="bomb-lamp"><i></i><b id="bomb-state">READY</b></span>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="title-screen" id="card">
                    <div id="orbit-surface"></div>
                    <div id="mode-screen"><div className="title-lockup">
                        <img className="title-art" src="assets/graphics/title.png" alt="Patrol"/>
                        <img className="location" src="assets/graphics/location.png" alt="Lake Country Â· Autumn"/>
                    </div>
                    <div className="mode-choices">
                        <button id="single-mode">Singleplayer</button>
                        <button id="multi-mode">Multiplayer</button>
                    </div></div>
                    <MatchOptions/>
                </div>
                <div className="telemetry" id="telemetry">
                    <div className="readouts">
                        <div className="readout"><small>SPD</small><b id="spd">159 KT</b></div>
                        <div className="readout"><small>ALT</small><b id="alt">928 FT</b></div>
                    </div>
                </div>
            </div>
            <section id="match-scoreboard" aria-label="Scoreboard">
                <h2>Scoreboard</h2>
                <div className="score-line score-heading"><span>Pilot</span><span>Kills</span></div>
                <div id="scoreboard-rows"></div>
            </section>
            <div id="crash-notice" className="crash-notice" role="status">
                <h1>AIRCRAFT LOST</h1>
                <div id="respawn-timer">RESPAWN IN <b id="respawn-count">5</b></div>
            </div>
            <button className="pause-button" id="pause-button" aria-label="Pause flight">
                <i></i><i></i>
            </button>
        </div>
        <PauseMenu/>
        <div className="loader" id="loader">
            <img className="loading-art" src="assets/graphics/title.png" alt="Patrol"/>
            <div className="loading-meta"><span>Loading</span><span id="pct">0%</span></div>
            <div className="track"><div id="progress" className="progress"></div></div>
        </div>
    </div>;
}
export function mountFlightDeck(onReady: () => void): void {
    mount(<FlightDeck onReady={onReady}/>);
}
