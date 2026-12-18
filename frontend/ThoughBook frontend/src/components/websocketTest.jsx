import { useEffect } from "react";


function WebSocketTest() {
  useEffect(() => {
    const socket = new WebSocket("ws://localhost:8000/ws");

    socket.onopen = () => {
      console.log("WebSocket connected");
      socket.send('hello fastapi')
    };

    return () => {
      socket.close();
    };
  }, []);

  return <div>WebSocket Test</div>;
}

export default WebSocketTest;