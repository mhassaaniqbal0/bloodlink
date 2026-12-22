import type { OnModuleDestroy } from '@nestjs/common';
import { WsAuthenticator } from '@nestjs/authentication';
import {
  type OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import type { AuthUser } from '../auth/auth-user.js';

export const userRoom = (userId: string) => `user:${userId}`;

/**
 * Live updates over socket.io at `/live`. The client connects with its access
 * token (`auth: { token }`) and is put in a room of its own.
 *
 * Events only say *which* request changed (`request.changed { id }`); the page
 * then reloads it over HTTP, so what each person may see is decided in one
 * place, by the REST API.
 */
@WebSocketGateway({ namespace: '/live' })
export class LiveGateway implements OnGatewayConnection, OnModuleDestroy {
  @WebSocketServer()
  private readonly server?: Namespace;

  constructor(private readonly wsAuth: WsAuthenticator) {}

  async handleConnection(client: Socket) {
    // Closes the connection itself when the token is missing or invalid.
    const result = await this.wsAuth.authenticateConnection(client);
    const user = result?.user as AuthUser | undefined;
    if (!user || client.disconnected) return;
    await client.join(userRoom(user.id));
    client.emit('ready');
  }

  /** Tells these users' open pages that a request changed. */
  requestChanged(requestId: string, userIds: string[]) {
    if (!this.server || userIds.length === 0) return;
    this.server
      .to(userIds.map(userRoom))
      .emit('request.changed', { id: requestId });
  }

  onModuleDestroy() {
    this.server?.disconnectSockets(true);
  }
}
