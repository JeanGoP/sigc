import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Table,
} from "react-bootstrap";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheck,
  faEdit,
  faExclamationTriangle,
  faFilter,
  faHeadset,
  faKey,
  faPhone,
  faSearch,
  faSync,
  faTimes,
  faTrash,
  faUser,
  faUserTie,
} from "@fortawesome/free-solid-svg-icons";
import { toast } from "react-toastify";
import {
  AsteriskUserExtensionDto,
  useWebRtcService,
} from "@app/services/WebRtc/webrtcService";

type AssignmentFilter = "all" | "assigned" | "unassigned";
type UserStatusFilter = "all" | "active" | "inactive";

function isExtensionAssigned(item: AsteriskUserExtensionDto): boolean {
  return item.isAssigned !== undefined
    ? item.isAssigned
    : Boolean(item.extension && item.extension !== "200");
}

export default function GestionExtensionesAsterisk() {
  const { listUserExtensions, assignUserExtension, unassignUserExtension } = useWebRtcService();
  const [extensions, setExtensions] = useState<AsteriskUserExtensionDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState<AssignmentFilter>("all");
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>("all");
  const [selectedUser, setSelectedUser] = useState<AsteriskUserExtensionDto | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [newExtension, setNewExtension] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchExtensions = useCallback(async () => {
    setLoading(true);
    try {
      const response = await listUserExtensions();
      if (response?.success && Array.isArray(response.data)) {
        setExtensions(response.data);
      } else {
        toast.error(response?.message || "No se pudieron obtener las extensiones");
      }
    } catch (err: any) {
      toast.error("Error al cargar extensiones: " + (err?.message || "Error desconocido"));
    } finally {
      setLoading(false);
    }
  }, [listUserExtensions]);

  useEffect(() => {
    fetchExtensions();
  }, [fetchExtensions]);

  const hasActiveFilters =
    searchTerm.trim().length > 0 ||
    assignmentFilter !== "all" ||
    statusFilter !== "all";

  const handleClearFilters = () => {
    setSearchTerm("");
    setAssignmentFilter("all");
    setStatusFilter("all");
  };

  const filteredExtensions = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return extensions.filter((item) => {
      if (term) {
        const matchesText =
          item.username.toLowerCase().includes(term) ||
          (item.fullName || "").toLowerCase().includes(term) ||
          (item.extension || "").toLowerCase().includes(term) ||
          String(item.userId).includes(term);
        if (!matchesText) return false;
      }

      if (assignmentFilter !== "all") {
        const assigned = isExtensionAssigned(item);
        if (assignmentFilter === "assigned" && !assigned) return false;
        if (assignmentFilter === "unassigned" && assigned) return false;
      }

      if (statusFilter !== "all") {
        if (statusFilter === "active" && !item.isActive) return false;
        if (statusFilter === "inactive" && item.isActive) return false;
      }

      return true;
    });
  }, [extensions, searchTerm, assignmentFilter, statusFilter]);

  const stats = useMemo(() => {
    const total = extensions.length;
    const assignedSpecific = extensions.filter((e) => isExtensionAssigned(e)).length;
    const unassigned = total - assignedSpecific;
    return { total, assignedSpecific, unassigned };
  }, [extensions]);

  const handleOpenEdit = (user: AsteriskUserExtensionDto) => {
    const hasAssignedExt =
      user.isAssigned !== undefined
        ? user.isAssigned
        : Boolean(user.extension && user.extension !== "200");
    setSelectedUser(user);
    setNewExtension(hasAssignedExt ? user.extension || "" : "");
    setNewPassword(hasAssignedExt ? user.password || "" : "");
    setShowModal(true);
  };

  const handleCloseModal = () => {
    if (!saving) {
      setShowModal(false);
      setSelectedUser(null);
      setNewExtension("");
      setNewPassword("");
    }
  };

  const handleUnassign = async () => {
    if (!selectedUser) return;
    if (
      !window.confirm(
        `¿Deseas liberar la extensión ${selectedUser.extension} de @${selectedUser.username}?`
      )
    ) {
      return;
    }

    setSaving(true);
    try {
      const response = await unassignUserExtension({
        userId: selectedUser.userId,
        username: selectedUser.username,
      });
      if (response?.success) {
        toast.success(`Extensión liberada para ${selectedUser.username}`);
        setShowModal(false);
        fetchExtensions();
      } else {
        toast.error(response?.message || "No fue posible liberar la extensión");
      }
    } catch (err: any) {
      toast.error("Error al liberar extensión: " + (err?.message || "Error de red"));
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    const cleanExt = newExtension.trim();
    if (!cleanExt) {
      toast.warn("Debes ingresar un número de extensión");
      return;
    }

    if (!/^\d{2,6}$/.test(cleanExt)) {
      toast.warn("La extensión debe contener solo números (ej: 201, 202)");
      return;
    }

    setSaving(true);
    try {
      const response = await assignUserExtension({
        userId: selectedUser.userId,
        username: selectedUser.username,
        extension: cleanExt,
        password: newPassword.trim() || undefined,
      });

      if (response?.success) {
        toast.success(`Extensión ${cleanExt} asignada a ${selectedUser.username}`);
        setShowModal(false);
        fetchExtensions();
      } else {
        toast.error(response?.message || "Error al asignar la extensión");
      }
    } catch (err: any) {
      toast.error("Error al guardar: " + (err?.message || "Error de red"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="gestion-extensiones-asterisk">
      {/* Overview Cards */}
      <Row className="mb-3 g-2">
        <Col xs={12} sm={4}>
          <Card
            className="shadow-sm border-0 bg-primary text-white h-100"
            role="button"
            onClick={() => setAssignmentFilter("all")}
            style={{
              cursor: "pointer",
              outline: assignmentFilter === "all" ? "2px solid rgba(255,255,255,0.85)" : "none",
            }}
            title="Mostrar todas las asignaciones"
          >
            <Card.Body className="d-flex align-items-center justify-content-between p-3">
              <div>
                <div className="small text-uppercase opacity-75 fw-bold">Total Asesores / Usuarios</div>
                <h3 className="mb-0 fw-bold">{stats.total}</h3>
              </div>
              <FontAwesomeIcon icon={faUserTie} size="2x" className="opacity-50" />
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={4}>
          <Card
            className="shadow-sm border-0 bg-success text-white h-100"
            role="button"
            onClick={() =>
              setAssignmentFilter((prev) => (prev === "assigned" ? "all" : "assigned"))
            }
            style={{
              cursor: "pointer",
              outline: assignmentFilter === "assigned" ? "2px solid rgba(255,255,255,0.9)" : "none",
            }}
            title="Filtrar solo usuarios con extensión asignada"
          >
            <Card.Body className="d-flex align-items-center justify-content-between p-3">
              <div>
                <div className="small text-uppercase opacity-75 fw-bold">Extensiones Individuales</div>
                <h3 className="mb-0 fw-bold">{stats.assignedSpecific}</h3>
              </div>
              <FontAwesomeIcon icon={faHeadset} size="2x" className="opacity-50" />
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={4}>
          <Card
            className="shadow-sm border-0 bg-warning text-dark h-100"
            role="button"
            onClick={() =>
              setAssignmentFilter((prev) => (prev === "unassigned" ? "all" : "unassigned"))
            }
            style={{
              cursor: "pointer",
              outline: assignmentFilter === "unassigned" ? "2px solid rgba(0,0,0,0.45)" : "none",
            }}
            title="Filtrar solo usuarios sin extensión asignada"
          >
            <Card.Body className="d-flex align-items-center justify-content-between p-3">
              <div>
                <div className="small text-uppercase opacity-75 fw-bold">Sin Extensión Asignada</div>
                <h3 className="mb-0 fw-bold">{stats.unassigned}</h3>
              </div>
              <FontAwesomeIcon icon={faExclamationTriangle} size="2x" className="opacity-50" />
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Main Table Card */}
      <Card className="shadow-sm border-0">
        <Card.Header className="bg-white py-3 border-bottom">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <div className="d-flex align-items-center gap-2">
              <div
                className="d-flex align-items-center justify-content-center bg-primary text-white rounded-circle"
                style={{ width: "36px", height: "36px" }}
              >
                <FontAwesomeIcon icon={faHeadset} />
              </div>
              <div>
                <h6 className="mb-0 fw-bold text-dark">Directorio de Extensiones Asterisk</h6>
                <small className="text-muted">
                  Asigna a cada usuario la extensión SIP que operará en la PBX y en las colas de atención
                </small>
              </div>
            </div>

            <div className="d-flex align-items-center gap-2">
              <Badge variant="light" className="border text-muted px-2 py-1">
                Mostrando {filteredExtensions.length} de {extensions.length}
              </Badge>
              <Button
                variant="outline-primary"
                size="sm"
                onClick={fetchExtensions}
                disabled={loading}
                title="Refrescar lista"
              >
                <FontAwesomeIcon icon={faSync} spin={loading} />
              </Button>
            </div>
          </div>

          {/* Filtros separados y acumulables */}
          <Row className="g-2 align-items-end">
            <Col xs={12} md={5}>
              <Form.Label className="small text-muted fw-semibold mb-1">
                <FontAwesomeIcon icon={faSearch} className="mr-1" />
                Usuario / Nombre / Extensión
              </Form.Label>
              <InputGroup size="sm">
                <Form.Control
                  type="text"
                  placeholder="Buscar por usuario, nombre, extensión o ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="bg-light"
                />
                {searchTerm && (
                  <Button
                    variant="outline-secondary"
                    size="sm"
                    onClick={() => setSearchTerm("")}
                    title="Limpiar búsqueda"
                  >
                    <FontAwesomeIcon icon={faTimes} />
                  </Button>
                )}
              </InputGroup>
            </Col>

            <Col xs={12} sm={6} md={3}>
              <Form.Label className="small text-muted fw-semibold mb-1">
                <FontAwesomeIcon icon={faFilter} className="mr-1" />
                Asignación de extensión
              </Form.Label>
              <Form.Control
                as="select"
                size="sm"
                value={assignmentFilter}
                onChange={(e) => setAssignmentFilter(e.target.value as AssignmentFilter)}
                className="bg-light"
              >
                <option value="all">Todas</option>
                <option value="assigned">Asignadas</option>
                <option value="unassigned">Sin asignar</option>
              </Form.Control>
            </Col>

            <Col xs={12} sm={6} md={2}>
              <Form.Label className="small text-muted fw-semibold mb-1">
                Estado del usuario
              </Form.Label>
              <Form.Control
                as="select"
                size="sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as UserStatusFilter)}
                className="bg-light"
              >
                <option value="all">Todos</option>
                <option value="active">Activos</option>
                <option value="inactive">Inactivos</option>
              </Form.Control>
            </Col>

            <Col xs={12} md={2} className="d-flex justify-content-md-end">
              <Button
                variant="outline-secondary"
                size="sm"
                className="w-100"
                onClick={handleClearFilters}
                disabled={!hasActiveFilters}
              >
                <FontAwesomeIcon icon={faTimes} className="mr-1" />
                Limpiar filtros
              </Button>
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          {loading && extensions.length === 0 ? (
            <div className="text-center py-5 text-muted">
              <Spinner animation="border" variant="primary" className="mb-2" />
              <div>Cargando directorio de extensiones...</div>
            </div>
          ) : filteredExtensions.length === 0 ? (
            <div className="text-center py-5 text-muted">
              <FontAwesomeIcon icon={faSearch} size="2x" className="mb-2 opacity-50" />
              <div className="mb-2">No se encontraron usuarios que coincidan con los filtros seleccionados.</div>
              {hasActiveFilters && (
                <Button variant="outline-primary" size="sm" onClick={handleClearFilters}>
                  <FontAwesomeIcon icon={faTimes} className="mr-1" />
                  Limpiar filtros
                </Button>
              )}
            </div>
          ) : (
            <div className="table-responsive">
              <Table hover className="align-middle mb-0">
                <thead className="table-light text-uppercase small text-muted">
                  <tr>
                    <th style={{ width: "70px" }}>ID</th>
                    <th>Asesor / Usuario</th>
                    <th>Nombre Completo</th>
                    <th style={{ width: "160px" }}>Extensión Asterisk</th>
                    <th style={{ width: "120px" }}>Estado</th>
                    <th style={{ width: "180px" }}>Última Asignación</th>
                    <th style={{ width: "120px" }} className="text-center">
                      Acción
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExtensions.map((item) => {
                    const isAssigned =
                      item.isAssigned !== undefined
                        ? item.isAssigned
                        : Boolean(item.extension && item.extension !== "200");
                    const hasDevFallback = !isAssigned && Boolean(item.extension);
                    return (
                      <tr key={item.userId}>
                        <td className="text-muted fw-bold">#{item.userId}</td>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <FontAwesomeIcon icon={faUser} className="text-muted opacity-50" />
                            <span className="fw-semibold text-dark">{item.username}</span>
                          </div>
                        </td>
                        <td>{item.fullName || <span className="text-muted">-</span>}</td>
                        <td>
                          {isAssigned ? (
                            <Badge variant="success" className="px-2 py-1">
                              <FontAwesomeIcon icon={faPhone} className="mr-1 small" />
                              Ext. {item.extension}
                            </Badge>
                          ) : hasDevFallback ? (
                            <Badge variant="info" className="px-2 py-1">
                              <FontAwesomeIcon icon={faPhone} className="mr-1 small" />
                              Ext. {item.extension} (Dev)
                            </Badge>
                          ) : (
                            <Badge variant="warning" className="px-2 py-1 text-dark">
                              <FontAwesomeIcon icon={faExclamationTriangle} className="mr-1 small" />
                              Sin asignar
                            </Badge>
                          )}
                        </td>
                        <td>
                          {item.isActive ? (
                            <Badge variant="success" pill>
                              Activo
                            </Badge>
                          ) : (
                            <Badge variant="danger" pill>
                              Inactivo
                            </Badge>
                          )}
                        </td>
                        <td className="small text-muted">
                          {item.updatedAtUtc ? (
                            new Date(item.updatedAtUtc).toLocaleString("es-CO", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })
                          ) : (
                            <span className="text-muted fst-italic">Sin registro</span>
                          )}
                        </td>
                        <td className="text-center">
                          <Button
                            variant="outline-primary"
                            size="sm"
                            className="px-2 py-1 d-inline-flex align-items-center gap-1"
                            onClick={() => handleOpenEdit(item)}
                          >
                            <FontAwesomeIcon icon={faEdit} />
                            <span>Editar</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>
          )}
        </Card.Body>
      </Card>

      {/* Modal for Assigning Extension */}
      <Modal show={showModal} onHide={handleCloseModal} centered backdrop="static">
        <Form onSubmit={handleSave}>
          <Modal.Header {...({ closeButton: !saving } as any)} className="bg-primary text-white">
            <Modal.Title className="fs-6 fw-bold d-flex align-items-center gap-2">
              <FontAwesomeIcon icon={faHeadset} />
              <span>Configurar Extensión Asterisk</span>
            </Modal.Title>
          </Modal.Header>

          <Modal.Body className="p-4">
            {selectedUser && (
              <Alert variant="info" className="d-flex align-items-center gap-2 py-2 mb-3">
                <FontAwesomeIcon icon={faUserTie} size="lg" />
                <div>
                  <div className="fw-bold">{selectedUser.fullName || selectedUser.username}</div>
                  <small className="text-muted">Usuario de sistema: @{selectedUser.username}</small>
                </div>
              </Alert>
            )}

            <Form.Group className="mb-3">
              <Form.Label className="fw-semibold">
                Número de Extensión SIP <span className="text-danger">*</span>
              </Form.Label>
              <InputGroup>
                <InputGroup.Text>
                  <FontAwesomeIcon icon={faPhone} />
                </InputGroup.Text>
                <Form.Control
                  type="text"
                  placeholder="Ej: 201, 202, 203..."
                  value={newExtension}
                  onChange={(e) => setNewExtension(e.target.value.replace(/[^\d]/g, ""))}
                  autoFocus
                  required
                  disabled={saving}
                />
              </InputGroup>
              <Form.Text className="text-muted small">
                Debe coincidir con el endpoint creado en la PBX Asterisk y asignado a la cola de asesores de esta empresa.
              </Form.Text>
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label className="fw-semibold">Contraseña SIP</Form.Label>
              <InputGroup>
                <InputGroup.Text>
                  <FontAwesomeIcon icon={faKey} />
                </InputGroup.Text>
                <Form.Control
                  type="password"
                  placeholder="Ingresa la clave de registro SIP entregada por Nethexa"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={saving}
                />
              </InputGroup>
              <Form.Text className="text-muted small">
                Si editas un usuario que ya tenía extensión y lo dejas vacío, se conservará su clave actual.
              </Form.Text>
            </Form.Group>
          </Modal.Body>

          <Modal.Footer className="bg-light d-flex justify-content-between">
            <div>
              {selectedUser &&
                (selectedUser.isAssigned !== undefined
                  ? selectedUser.isAssigned
                  : Boolean(selectedUser.extension && selectedUser.extension !== "200")) && (
                  <Button
                    variant="outline-danger"
                    type="button"
                    onClick={handleUnassign}
                    disabled={saving}
                  >
                    <FontAwesomeIcon icon={faTrash} className="mr-1" />
                    Liberar Extensión
                  </Button>
                )}
            </div>
            <div className="d-flex" style={{ gap: 8 }}>
              <Button variant="secondary" onClick={handleCloseModal} disabled={saving}>
                Cancelar
              </Button>
              <Button variant="primary" type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Spinner size="sm" animation="border" className="mr-1" />
                    Guardando...
                  </>
                ) : (
                  <>
                    <FontAwesomeIcon icon={faCheck} className="mr-1" />
                    Guardar Extensión
                  </>
                )}
              </Button>
            </div>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
}
