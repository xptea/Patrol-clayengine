export function Compass(): JSX.Element {
    return <div id="flight-compass" className="compass" aria-label="Aircraft heading">
        <div className="bearing-window">
            <img id="bearing-tape" className="bearing-tape" src="assets/graphics/compass.png" alt=""/>
        </div>
        <i className="bearing-index"></i>
        <span className="bearing-line" id="bearing-line">N 000°</span>
    </div>;
}

const rose = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];

export class HeadingDisplay {
    private readonly root=document.getElementById("flight-compass")!;
    private readonly bearing=document.getElementById("bearing-line")!;
    private readonly tape=document.getElementById("bearing-tape")!;
    private shownDegrees=-1;
    private tapeHalfDegree=-1;
    constructor(){this.root.style.display="none";}
    update(heading:number,visible:boolean):void {
        const display=visible?"flex":"none";
        if(this.root.style.display!==display)this.root.style.display=display;
        if(!visible)return;
        const angle = ((heading * 180 / Math.PI) % 360 + 360) % 360;
        const degrees = Math.round(angle) % 360;
        if (degrees !== this.shownDegrees) {
            this.shownDegrees = degrees;
            const direction = rose[Math.floor((degrees + 11.25) / 22.5) % 16];
            this.bearing.textContent = direction + " " + String(degrees).padStart(3,"0") + "°";
        }
        const halfDegree = Math.round(angle * 2);
        if (halfDegree !== this.tapeHalfDegree) {
            this.tapeHalfDegree = halfDegree;
            // Three copies of the compass rose allow the view to pass north continuously.
            const left = 7.2 - (360 + halfDegree * 0.5) * 0.144;
            this.tape.style.transform = "translateX("+left.toFixed(3)+"rem)";
        }
    }
}
