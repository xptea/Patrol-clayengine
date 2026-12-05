using System;
using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

internal sealed class LanBridge : IDisposable
{
    private const int RoomPort = 47100;
    private const int MaxPacket = 131072;
    private readonly TcpListener menu;
    private readonly ConcurrentQueue<Packet> inbox = new ConcurrentQueue<Packet>();
    private readonly ConcurrentDictionary<int, Peer> peers = new ConcurrentDictionary<int, Peer>();
    private TcpListener room;
    private Peer host;
    private int nextId;
    public readonly string Token = Guid.NewGuid().ToString("N");
    public int Port { get { return ((IPEndPoint)menu.LocalEndpoint).Port; } }

    public sealed class Packet { public int id; public string body; }
    private sealed class Peer
    {
        public readonly TcpClient Socket;
        public readonly StreamReader Input;
        public readonly StreamWriter Output;
        public Peer(TcpClient socket)
        {
            Socket = socket;
            Socket.NoDelay = true;
            Socket.SendTimeout = 1500;
            var stream = Socket.GetStream();
            Input = new StreamReader(stream, new UTF8Encoding(false));
            Output = new StreamWriter(stream, new UTF8Encoding(false)) { AutoFlush = true };
        }
        public void Send(string text) { Output.WriteLine(text); }
    }

    public LanBridge()
    {
        menu = new TcpListener(IPAddress.Loopback, 47629);
        try { menu.Start(); }
        catch (SocketException error) {
            if (error.SocketErrorCode != SocketError.AddressAlreadyInUse) throw;
            menu = new TcpListener(IPAddress.Loopback, 47630);
            menu.Start();
        }
        ThreadPool.QueueUserWorkItem(delegate {
            try {
                while (true) {
                    var client = menu.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem(delegate { HandleMenu(client); });
                }
            } catch (SocketException) { }
        });
    }

    private static bool PrivateAddress(IPAddress address)
    {
        byte[] a = address.GetAddressBytes();
        return a.Length == 4 && (a[0] == 127 || a[0] == 10 || a[0] == 26 ||
            (a[0] == 100 && a[1] >= 64 && a[1] <= 127) ||
            (a[0] == 192 && a[1] == 168) || (a[0] == 172 && a[1] >= 16 && a[1] <= 31) ||
            (a[0] == 169 && a[1] == 254));
    }

    private void OpenRoom()
    {
        var listener = new TcpListener(IPAddress.Any, RoomPort);
        listener.ExclusiveAddressUse = true;
        listener.Start();
        room = listener;
        ThreadPool.QueueUserWorkItem(delegate {
            try {
                while (true) {
                    var socket = listener.AcceptTcpClient();
                    if (!PrivateAddress(((IPEndPoint)socket.Client.RemoteEndPoint).Address) || peers.Count >= 8) {
                        socket.Close();
                        continue;
                    }
                    if (!Object.ReferenceEquals(room, listener)) { socket.Close(); break; }
                    var peer = new Peer(socket);
                    int id = Interlocked.Increment(ref nextId);
                    if (!peers.TryAdd(id, peer)) { socket.Close(); continue; }
                    try { peer.Send(id.ToString()); }
                    catch (IOException) { PeerLeft(peer, id); continue; }
                    ThreadPool.QueueUserWorkItem(delegate { ReadPeer(peer, id); });
                }
            } catch (SocketException) { }
        });
    }

    private int JoinRoom(string destination)
    {
        IPAddress address;
        if (!IPAddress.TryParse(destination, out address) || !PrivateAddress(address))
            throw new IOException("Enter a private LAN, Tailscale, or Radmin VPN IPv4 address.");
        var socket = new TcpClient(AddressFamily.InterNetwork);
        try {
            var pending = socket.BeginConnect(address, RoomPort, null, null);
            using (var ready = pending.AsyncWaitHandle) {
                if (!ready.WaitOne(4500)) throw new IOException("Connection timed out. Check that the host is in the lobby and TCP 47100 is allowed on the VPN.");
                socket.EndConnect(pending);
            }
            socket.ReceiveTimeout = 4500;
            var peer = new Peer(socket);
            int id;
            if (!Int32.TryParse(ReadLine(peer.Input), out id) || id < 1)
                throw new IOException("This address is not running a compatible Patrol room.");
            socket.ReceiveTimeout = 0;
            host = peer;
            ThreadPool.QueueUserWorkItem(delegate { ReadPeer(peer, 0); });
            return id;
        } catch { socket.Close(); throw; }
    }

    private static string ReadLine(StreamReader input)
    {
        var result = new StringBuilder();
        while (result.Length < MaxPacket) {
            int ch = input.Read();
            if (ch < 0) return null;
            if (ch == '\n') return result.ToString().TrimEnd('\r');
            result.Append((char)ch);
        }
        throw new IOException("Message exceeded the room limit.");
    }

    private void ReadPeer(Peer peer, int id)
    {
        try {
            string message;
            while ((message = ReadLine(peer.Input)) != null) {
                if (inbox.Count >= 256) throw new IOException("Room message limit exceeded.");
                inbox.Enqueue(new Packet { id = id, body = message });
            }
        } catch (IOException) { }
        catch (ObjectDisposedException) { }
        finally { PeerLeft(peer, id); }
    }

    private void PeerLeft(Peer peer, int id)
    {
        Peer removed;
        bool active=id==0 ? Object.ReferenceEquals(host, peer) : peers.TryRemove(id, out removed);
        peer.Socket.Close();
        if(active) inbox.Enqueue(new Packet { id = id, body = "" });
    }

    private void HandleMenu(TcpClient client)
    {
        using (client) {
            client.ReceiveTimeout = 2500;
            client.SendTimeout = 2500;
            var stream = client.GetStream();
            var input = new StreamReader(stream, new UTF8Encoding(false));
            var json = new JavaScriptSerializer { MaxJsonLength = 2 * MaxPacket };
            string status = "200 OK", response = "";
            try {
                string request = ReadLine(input) ?? "";
                string header;
                bool authorized = false;
                int size = 0;
                while (!String.IsNullOrEmpty(header = ReadLine(input))) {
                    if (header.StartsWith("X-Patrol-Lan:", StringComparison.OrdinalIgnoreCase) &&
                        header.Substring(13).Trim() == Token) authorized = true;
                    if (header.StartsWith("Content-Length: ", StringComparison.OrdinalIgnoreCase)) Int32.TryParse(header.Substring(16), out size);
                    if (header.StartsWith("Origin:", StringComparison.OrdinalIgnoreCase)) throw new IOException("Invalid room request.");
                }
                if (!authorized) throw new IOException("The LAN launcher rejected the game session.");
                if (size < 0 || size >= MaxPacket) throw new IOException("Invalid room message length.");
                var data = new char[size];
                if (input.ReadBlock(data, 0, size) != size) throw new IOException("Incomplete room request.");
                string body = new string(data);
                lock (this) {
                    if (request.StartsWith("POST /host HTTP/")) {
                        CloseRoom(); OpenRoom(); response = "0";
                    } else if (request.StartsWith("POST /join HTTP/")) {
                        CloseRoom(); response = JoinRoom(body).ToString();
                    } else if (request.StartsWith("POST /exchange HTTP/")) {
                        if (body.Length != 0) {
                            if (host != null) host.Send(body);
                            else foreach (var item in peers) {
                                try { item.Value.Send(body); }
                                catch (IOException) { item.Value.Socket.Close(); }
                                catch (ObjectDisposedException) { }
                            }
                        }
                        var packets = new System.Collections.Generic.List<Packet>();
                        Packet packet;
                        while (packets.Count < 64 && inbox.TryDequeue(out packet)) packets.Add(packet);
                        response = json.Serialize(packets);
                    } else if (request.StartsWith("POST /leave HTTP/")) {
                        CloseRoom();
                    } else throw new IOException("Invalid room request.");
                }
            } catch (Exception error) { status = "400 Bad Request"; response = error.Message; }
            try {
                var bytes = Encoding.UTF8.GetBytes(response);
                var headers = Encoding.ASCII.GetBytes("HTTP/1.1 " + status + "\r\nContent-Length: " + bytes.Length + "\r\nConnection: close\r\n\r\n");
                stream.Write(headers, 0, headers.Length);
                stream.Write(bytes, 0, bytes.Length);
            } catch (IOException) { }
        }
    }

    private void CloseRoom()
    {
        if (room != null) { room.Stop(); room = null; }
        if (host != null) { var previous=host; host=null; previous.Socket.Close(); }
        foreach (var item in peers) item.Value.Socket.Close();
        peers.Clear();
        Packet stale;
        while (inbox.TryDequeue(out stale)) { }
    }

    public void Dispose() { menu.Stop(); lock (this) CloseRoom(); }
}
