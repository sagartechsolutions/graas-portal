import type { RobotCfg } from "@/lib/lab";

/* A picture of the student's robot to show friends: the robot, its name and the GRAAS address. It never carries the
   student's own name, class, school or member number. */
export async function shareRobot(svg: SVGSVGElement, r: RobotCfg): Promise<"shared" | "saved" | "failed"> {
  try {
    const copy = svg.cloneNode(true) as SVGSVGElement;
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute("width", "720");
    copy.setAttribute("height", "810");
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 1080;
    c.height = 1350;
    const g = c.getContext("2d")!;
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, 1080, 1350);
    g.strokeStyle = "#e2e4e9";
    g.lineWidth = 2;
    for (let i = 0; i <= 1080; i += 54) g.strokeRect(i, -10, 0.01, 1400);
    for (let i = 0; i <= 1350; i += 54) g.strokeRect(-10, i, 1100, 0.01);
    g.fillStyle = "#000e21";
    g.textAlign = "center";
    const font = getComputedStyle(document.body).fontFamily;
    g.font = `700 76px ${font}`;
    g.fillText(r.name ? `Meet ${r.name}` : "Meet my robot", 540, 150, 960);
    g.font = `500 38px ${font}`;
    g.fillStyle = "#4a515c";
    g.fillText("I built this robot in the GRAAS Robo Lab", 540, 212, 960);
    g.drawImage(img, 190, 260, 700, 787);
    g.fillStyle = "#02ae3e";
    g.fillRect(0, 1140, 1080, 14);
    g.fillStyle = "#ffc53d";
    g.fillRect(0, 1154, 1080, 8);
    g.fillStyle = "#000e21";
    g.font = `700 54px ${font}`;
    g.fillText("GRAAS", 540, 1232);
    g.font = `500 34px ${font}`;
    g.fillStyle = "#4a515c";
    g.fillText("Global Robotics And Automation Society   graas.org.in", 540, 1288, 1000);
    const blob: Blob = await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/png"));
    const file = new File([blob], "my-robot.png", { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: "I built a robot in the GRAAS Robo Lab! graas.org.in" });
        return "shared";
      } catch (e) {
        if ((e as Error).name === "AbortError") return "shared";
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "my-robot.png";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return "saved";
  } catch {
    return "failed";
  }
}
