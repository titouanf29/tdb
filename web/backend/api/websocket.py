"""
WebSocket routes for real-time updates
"""
import asyncio
import base64
import hashlib
import hmac
import json
import os
from typing import Dict, Set, Optional
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()


class ConnectionManager:
    """Manage WebSocket connections"""

    def __init__(self):
        self.active_connections: Dict[str, Set[WebSocket]] = {}
        self.user_connections: Dict[int, WebSocket] = {}

    async def connect(self, websocket: WebSocket, channel: str):
        await websocket.accept()
        if channel not in self.active_connections:
            self.active_connections[channel] = set()
        self.active_connections[channel].add(websocket)

    def disconnect(self, websocket: WebSocket, channel: str):
        if channel in self.active_connections:
            self.active_connections[channel].discard(websocket)

    async def broadcast(self, channel: str, message: dict):
        if channel in self.active_connections:
            dead_connections = set()
            for connection in self.active_connections[channel]:
                try:
                    await connection.send_json(message)
                except Exception:
                    dead_connections.add(connection)
            # Clean up dead connections
            self.active_connections[channel] -= dead_connections


manager = ConnectionManager()

from .secret_jwt import SECRET as _JWT_SECRET_RAW  # voir secret_jwt.py
_JWT_SECRET = _JWT_SECRET_RAW


def _b64url_decode(s: str) -> bytes:
    padding = 4 - len(s) % 4
    if padding != 4:
        s += "=" * padding
    return base64.urlsafe_b64decode(s)


def _lire_jeton(token: Optional[str]) -> Optional[dict]:
    """Le contenu d'un jeton signé et encore valable, sinon None."""
    if not token:
        return None
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        header_b64, payload_b64, sig_b64 = parts
        message = f"{header_b64}.{payload_b64}".encode()
        expected_sig = hmac.new(
            _JWT_SECRET.encode(), message, hashlib.sha256
        ).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            return None
        payload = json.loads(_b64url_decode(payload_b64))
        # Verify token expiry
        import time
        exp = payload.get("exp")
        if exp is None or time.time() > exp:
            return None
        payload["sub"] = int(payload["sub"])
        return payload
    except Exception:
        return None


async def _compte_ouvert(token: Optional[str]) -> Optional[int]:
    """Le compte derrière ce jeton, s'il a encore le droit d'écouter.

    Les mêmes règles que `get_current_user` : un jeton d'avant un changement de
    mot de passe ne vaut plus rien, un compte suspendu n'entend plus rien."""
    jeton = _lire_jeton(token)
    if not jeton:
        return None
    from .database import execute_query
    from .routes.auth import suspension_de
    lignes = await execute_query("SELECT * FROM web_users WHERE id = ?", (jeton["sub"],))
    if not lignes:
        return None
    compte = dict(lignes[0])
    change = compte.get("password_changed_at")
    if (change and jeton.get("pwc") != change) or suspension_de(compte):
        return None
    return compte["id"]


websocket_router = APIRouter()


@websocket_router.websocket("/prices/{symbols}")
async def websocket_prices(websocket: WebSocket, symbols: str, token: Optional[str] = None):
    """
    Real-time price updates for symbols — requires valid JWT.
    symbols: comma-separated list (e.g., "AAPL,MSFT,GOOGL")
    """
    if await _compte_ouvert(token) is None:
        await websocket.close(code=4401)
        return

    await manager.connect(websocket, f"prices:{symbols}")

    symbol_list = [s.strip().upper() for s in symbols.split(",")]

    try:
        from .routes._prices import fetch_prices

        while True:
            # suspendu ou déconnecté pendant qu'il écoutait : on raccroche
            if await _compte_ouvert(token) is None:
                await websocket.close(code=4401)
                raise WebSocketDisconnect(4401)
            price_data = await fetch_prices(symbol_list[:10])
            prices = {}
            for symbol in symbol_list[:10]:
                p = price_data.get(symbol, {})
                prices[symbol] = {
                    "price": round(p.get("price", 0), 2),
                    "change": round(p.get("change", 0), 2)
                }

            await websocket.send_json({
                "type": "prices",
                "data": prices
            })

            await asyncio.sleep(15)  # Update every 15 seconds

    except WebSocketDisconnect:
        manager.disconnect(websocket, f"prices:{symbols}")


@websocket_router.websocket("/portfolio/{user_id}")
async def websocket_portfolio(websocket: WebSocket, user_id: int, token: Optional[str] = None):
    """
    Real-time portfolio updates for a user — requires valid JWT matching user_id.
    """
    authenticated_id = await _compte_ouvert(token)
    if authenticated_id is None or authenticated_id != user_id:
        await websocket.close(code=4401)
        return

    await manager.connect(websocket, f"portfolio:{user_id}")

    try:
        from .database import execute_query
        from .routes._contrats import prix_pour
        from .routes._prices import fetch_prices

        while True:
            if await _compte_ouvert(token) is None:
                await websocket.close(code=4401)
                raise WebSocketDisconnect(4401)
            # Get open positions
            positions = await execute_query(
                "SELECT * FROM positions WHERE user_id = ? AND status = 'open' "
                "AND (archived IS NULL OR archived = 0)",
                (str(user_id),)  # cette colonne est un texte : PostgreSQL refuse un nombre
            )

            total_value = 0
            total_pnl = 0
            position_data = []

            if positions:
                symbols = list({pos["symbol"] for pos in positions})
                price_data = await fetch_prices(symbols)

                for pos in positions:
                    p = price_data.get(pos["symbol"], {})
                    current_price = prix_pour(pos, p) or pos["entry_price"]

                    if pos["direction"] == "LONG":
                        pnl = (current_price - pos["entry_price"]) * pos["quantity"]
                    else:
                        pnl = (pos["entry_price"] - current_price) * pos["quantity"]

                    value = current_price * pos["quantity"]
                    total_value += value
                    total_pnl += pnl

                    position_data.append({
                        "id": pos["id"],
                        "symbol": pos["symbol"],
                        "direction": pos["direction"],
                        "current_price": round(current_price, 2),
                        "entry_price": pos["entry_price"],
                        "pnl": round(pnl, 2),
                        "pnl_percent": round((pnl / (pos["entry_price"] * pos["quantity"])) * 100, 2)
                    })

            await websocket.send_json({
                "type": "portfolio",
                "data": {
                    "total_value": round(total_value, 2),
                    "total_pnl": round(total_pnl, 2),
                    "positions": position_data
                }
            })

            await asyncio.sleep(15)  # Update every 15 seconds

    except WebSocketDisconnect:
        manager.disconnect(websocket, f"portfolio:{user_id}")


@websocket_router.websocket("/alerts/{user_id}")
async def websocket_alerts(websocket: WebSocket, user_id: int, token: Optional[str] = None):
    """
    Real-time alerts for a user — requires valid JWT matching user_id.
    """
    authenticated_id = await _compte_ouvert(token)
    if authenticated_id is None or authenticated_id != user_id:
        await websocket.close(code=4401)
        return

    await manager.connect(websocket, f"alerts:{user_id}")
    manager.user_connections[user_id] = websocket

    try:
        while True:
            await websocket.receive()  # block until client disconnects

    except WebSocketDisconnect:
        manager.disconnect(websocket, f"alerts:{user_id}")
        if user_id in manager.user_connections:
            del manager.user_connections[user_id]


async def send_alert_to_user(user_id: int, alert: dict):
    """Send an alert to a specific user"""
    if user_id in manager.user_connections:
        try:
            await manager.user_connections[user_id].send_json({
                "type": "alert",
                "data": alert
            })
        except Exception:
            pass


@websocket_router.websocket("/admin-notifications")
async def websocket_admin_notifications(websocket: WebSocket, token: Optional[str] = None):
    """
    Real-time admin notifications stream — admin only.
    Sends current notifications on connect, then pushes new ones via broadcast.
    """
    user_id = await _compte_ouvert(token)
    if user_id is None:
        await websocket.close(code=4401)
        return

    from .database import execute_query

    # Verify the user is admin
    rows = await execute_query("SELECT is_admin FROM web_users WHERE id = ?", (user_id,))
    if not rows or not rows[0].get("is_admin"):
        await websocket.close(code=4403)
        return

    await manager.connect(websocket, "admin-notifications")
    try:
        # Send current notifications immediately on connect
        notifications = await execute_query(
            "SELECT * FROM admin_notifications ORDER BY created_at DESC LIMIT 20"
        )
        unread = sum(1 for n in notifications if not n.get("is_read"))
        await websocket.send_json({
            "type": "admin_notifications",
            "data": {"notifications": notifications, "unread_count": unread}
        })

        # Keep alive — new notifications are pushed via broadcast_admin_notification()
        while True:
            await websocket.receive()  # block until client disconnects

    except WebSocketDisconnect:
        manager.disconnect(websocket, "admin-notifications")


async def broadcast_admin_notification(notification: dict):
    """Broadcast a new admin notification to all connected admin clients."""
    await manager.broadcast("admin-notifications", {
        "type": "new_admin_notification",
        "data": notification
    })
