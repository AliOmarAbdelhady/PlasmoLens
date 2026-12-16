import { Booth } from "@/components/Booth";
import "@/lib/i18n";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Live } from "@/components/Live";
import type { RoomMessage, RoomState } from "@plasmolens/domain";

jest.mock("expo-file-system", () => ({
  Paths: { document: "doc", cache:"cache" }, File:class {exists=false}, Directory:class {},
}));
jest.mock("expo-updates", () => ({}));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}) }));
jest.mock("@tanstack/react-query",()=>({useQuery:()=>({data:"https://example.org"})}));
const initial:RoomState={type:"state",phase:"lobby",code:"012345",round:1,total:5,players:[{name:"Ali",connected:true,score:0}],answer:null,label:null,decision:null,answered:0,counts:null,file:null};
class MockSocket{
  static OPEN=1;
  static current:MockSocket;
  readyState=1;
  constructor(){MockSocket.current=this;}
  send=jest.fn();
  close=jest.fn();
  onopen=()=>{};
  onmessage=(_event:{data:string})=>{void _event;};
  async dispatch(...events:RoomMessage[]){
    await act(async()=>{events.forEach(e=>this.onmessage({data:JSON.stringify(e)}));});
  }
}
const original=global.WebSocket;
beforeEach(()=>{global.WebSocket=MockSocket as unknown as typeof WebSocket;});
afterEach(()=>{global.WebSocket=original;});
const tap=async(name:string)=>fireEvent.press(screen.getByRole("button",{name}));
test("guest joins with a nickname and leading zero, locks answer, sees shared reveal",async()=>{
  await render(<Live/>);
  await fireEvent.changeText(screen.getByLabelText("Nickname"),"Ali");
  await fireEvent.changeText(screen.getByLabelText("Room code"),"٠١٢٣٤٥");
  await tap("Join a game");
  const ws=MockSocket.current;
  ws.onopen();
  expect(JSON.parse(ws.send.mock.calls[0][0])).toEqual({type:"join",name:"Ali",code:"012345"});
  const question={...initial,phase:"question" as const,file:"example.png"};
  await ws.dispatch({type:"welcome",code:initial.code,name:"Ali",role:"player",token:"seat"},question);
  const vote = () => screen.getByRole("button", { name: "Uninfected" });
  expect(vote()).toBeDisabled();
  await fireEvent(screen.getByLabelText("Cell to classify"), "error");
  expect(vote()).toBeDisabled();
  await tap("Retry");
  expect(vote()).toBeDisabled();
  await fireEvent(screen.getByLabelText("Cell to classify"), "load");
  expect(vote()).toBeEnabled();
  await tap("Uninfected");
  expect(ws.send).toHaveBeenLastCalledWith(JSON.stringify({type:"answer",answer:"Uninfected"}));
  await ws.dispatch({...question,answer:"Uninfected",answered:1});
  expect(screen.queryByRole("button",{name:"Parasitized"})).toBeNull();
  await ws.dispatch({...question,phase:"reveal",label:"Uninfected",decision:"Parasitized",answer:"Uninfected"});
  expect(screen.getByText("Dataset · Uninfected")).toBeTruthy();
});
test("host invitation and round controls only appear after a server welcome",async()=>{
  await render(<Live/>);
  await tap("Host a game");
  const ws=MockSocket.current;
  ws.onopen();
  await ws.dispatch({type:"welcome",code:initial.code,name:"",role:"host",token:"seat"},initial);
  expect(screen.getByText("https://example.org/live?code=012345")).toBeTruthy();
  await tap("Start game");
  expect(ws.send).toHaveBeenLastCalledWith(JSON.stringify({type:"start"}));
});

test("the app generates each card QR and the poster links to the first specimen", async () => {
  await render(<Booth/>);
  const qr = () => screen.getByLabelText("Scan to investigate").props.source.uri;
  expect(qr()).toContain("/booth/1/qr.png");
  await tap("Next");
  expect(qr()).toContain("/booth/2/qr.png");
  expect(screen.getByText("https://example.org/booth?sample=2")).toBeTruthy();
  await tap("Scientific poster");
  expect(qr()).toContain("/booth/1/qr.png");
  await fireEvent(screen.getByLabelText("Scan to investigate"), "error");
  expect(screen.getByRole("alert")).toBeTruthy();
});
